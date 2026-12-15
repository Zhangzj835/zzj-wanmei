/**
 * 本地 SD ONNX 推理子进程。主进程通过 fork 启动，勿在主线程直接跑 ORT。
 *
 * 协议：
 *   { type:'init', modelId, modelDir, preferGpu? }
 *   { type:'generate', id, prompt, negativePrompt?, width, height, steps, guidanceScale, seed,
 *     referenceImagePath?, strength?, outputPath }
 *   { type:'shutdown' }
 * 回复：
 *   { type:'ready' } | { type:'progress', id, percent, message } | { type:'ok', id } | { type:'error', id?, message }
 */
import { createRequire } from 'module'
import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { ClipTokenizer } from './local-image-clip'
import {
  VAE_SCALING_FACTOR,
  addNoise,
  ddimStep,
  eulerDiscreteStep,
  makeTimesteps,
  randn,
  scaleModelInput,
  setSeed,
  sigmaAt
} from './local-image-scheduler'
const require = createRequire(__filename)

type OrtModule = typeof import('onnxruntime-node')
type OrtSession = import('onnxruntime-node').InferenceSession
type OrtTensor = import('onnxruntime-node').Tensor

type LocalImageModelId =
  | 'sd-turbo'
  | 'sd-1.5-fp16'
  | 'realistic-vision-v6'
  | 'epicrealism'

const IMG2IMG_MODELS = new Set<LocalImageModelId>([
  'sd-1.5-fp16',
  'realistic-vision-v6',
  'epicrealism'
])

const EULER_MODELS = new Set<LocalImageModelId>([
  'sd-turbo',
  'realistic-vision-v6',
  'epicrealism'
])

/** FP32 CFG 旗舰：UNet ~3.4GB，DirectML 上 MatMul/Softmax 常空消息崩溃或杀进程 */
const FORCE_CPU_MODELS = new Set<LocalImageModelId>([
  'realistic-vision-v6',
  'epicrealism'
])

type Incoming =
  | { type: 'init'; modelId: LocalImageModelId; modelDir: string; preferGpu?: boolean }
  | {
      type: 'generate'
      id: string
      prompt: string
      negativePrompt?: string
      width: number
      height: number
      steps: number
      guidanceScale: number
      seed: number
      referenceImagePath?: string
      strength?: number
      outputPath: string
    }
  | { type: 'shutdown' }

let ort: OrtModule | null = null
let modelId: LocalImageModelId | null = null
let modelDir = ''
let tokenizer: ClipTokenizer | null = null
let textEncoder: OrtSession | null = null
let unet: OrtSession | null = null
let vaeDecoder: OrtSession | null = null
let vaeEncoder: OrtSession | null = null
let preferGpu = false

function send(msg: Record<string, unknown>): void {
  if (typeof process.send === 'function') process.send(msg)
}

function loadOrt(): OrtModule {
  return require('onnxruntime-node') as OrtModule
}

async function createSession(
  modelPath: string,
  opts?: { forceCpu?: boolean }
): Promise<OrtSession> {
  if (!ort) ort = loadOrt()
  // onnxruntime-node 使用短名 cpu / dml（不是 CPUExecutionProvider）
  // VAE 的 Resize 在 DirectML 上常空消息崩溃，解码/编码一律 CPU
  const providers: string[] = []
  if (!opts?.forceCpu && preferGpu && process.platform === 'win32') {
    providers.push('dml')
  }
  providers.push('cpu')
  try {
    return await ort.InferenceSession.create(modelPath, {
      executionProviders: providers,
      graphOptimizationLevel: 'all'
    })
  } catch (firstErr) {
    // GPU/DML 失败时强制 CPU
    try {
      return await ort.InferenceSession.create(modelPath, {
        executionProviders: ['cpu'],
        graphOptimizationLevel: 'all'
      })
    } catch (cpuErr) {
      const a = firstErr instanceof Error ? firstErr.message : String(firstErr)
      const b = cpuErr instanceof Error ? cpuErr.message : String(cpuErr)
      throw new Error(`加载 ONNX 失败：${b}（先前：${a}）`)
    }
  }
}

async function handleInit(
  id: LocalImageModelId,
  dir: string,
  gpu?: boolean
): Promise<void> {
  // 大体积 FP32 模型强制 CPU，避免 DirectML 原生崩溃（表现为 worker code=null）
  preferGpu = Boolean(gpu) && !FORCE_CPU_MODELS.has(id)
  modelId = id
  modelDir = dir
  cachedTimestep = null
  ort = loadOrt()

  const tok = {
    vocabPath: join(dir, 'tokenizer', 'vocab.json'),
    mergesPath: join(dir, 'tokenizer', 'merges.txt')
  }
  if (!existsSync(tok.vocabPath) || !existsSync(tok.mergesPath)) {
    throw new Error('缺少 CLIP tokenizer（vocab.json / merges.txt）')
  }
  tokenizer = new ClipTokenizer(tok.vocabPath, tok.mergesPath)

  const epHint = preferGpu ? '（尝试 GPU）' : '（CPU）'
  send({ type: 'progress', percent: 5, message: `加载 text_encoder${epHint}…` })
  textEncoder = await createSession(join(dir, 'text_encoder', 'model.onnx'))
  send({ type: 'progress', percent: 35, message: `加载 unet${epHint}…` })
  unet = await createSession(join(dir, 'unet', 'model.onnx'))
  send({ type: 'progress', percent: 70, message: '加载 vae_decoder（CPU）…' })
  vaeDecoder = await createSession(join(dir, 'vae_decoder', 'model.onnx'), {
    forceCpu: true
  })
  if (IMG2IMG_MODELS.has(id)) {
    send({ type: 'progress', percent: 85, message: '加载 vae_encoder（CPU）…' })
    vaeEncoder = await createSession(join(dir, 'vae_encoder', 'model.onnx'), {
      forceCpu: true
    })
  } else {
    vaeEncoder = null
  }
  send({ type: 'ready' })
}

function feedName(session: OrtSession, candidates: string[], fallbackIndex = 0): string {
  for (const c of candidates) {
    if (session.inputNames.includes(c)) return c
  }
  return session.inputNames[fallbackIndex] || candidates[0]!
}

async function encodePrompt(text: string): Promise<Float32Array> {
  if (!tokenizer || !textEncoder || !ort) throw new Error('未初始化')
  const ids = tokenizer.encode(text)
  const name = feedName(textEncoder, ['input_ids'], 0)

  const runWith = async (tensor: OrtTensor): Promise<Float32Array> => {
    const out = await textEncoder!.run({ [name]: tensor })
    const first = out[textEncoder!.outputNames[0]!]
    if (!first || !(first.data instanceof Float32Array)) {
      throw new Error('text_encoder 输出无效')
    }
    return first.data as Float32Array
  }

  // Realistic Vision / Optimum：input_ids 为 int64；部分旧导出为 int32
  const int64 = new ort.Tensor(
    'int64',
    BigInt64Array.from(Array.from(ids, (x) => BigInt(x))),
    [1, 77]
  )
  try {
    return await runWith(int64)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/expected:\s*\(tensor\(int32\)\)/i.test(msg)) {
      return await runWith(new ort.Tensor('int32', ids, [1, 77]))
    }
    throw err
  }
}

function concatEmbeddings(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length + b.length)
  out.set(a, 0)
  out.set(b, a.length)
  return out
}

function applyCfg(
  noisePred: Float32Array,
  guidanceScale: number
): Float32Array {
  // batch=2: [uncond | cond]
  const half = noisePred.length / 2
  const uncond = noisePred.subarray(0, half)
  const cond = noisePred.subarray(half)
  const out = new Float32Array(half)
  for (let i = 0; i < half; i++) {
    out[i] = uncond[i]! + guidanceScale * (cond[i]! - uncond[i]!)
  }
  return out
}

type TimestepKind = 'float32' | 'int64'
type TimestepRank = 'scalar' | 'vec1'

/**
 * UNet timestep：
 * - Realistic Vision / 多数 Optimum：float32 **标量**（dims=[]）；[1] 在 CFG batch=2 会炸 time_proj
 * - 部分旧导出：int64 / float32 向量 [1]
 */
function makeTimestepCandidates(
  t: number
): Array<{ kind: TimestepKind; rank: TimestepRank; tensor: OrtTensor }> {
  if (!ort) return []
  const f = Number(t)
  const bi = BigInt(Math.trunc(t))
  return [
    {
      kind: 'float32',
      rank: 'scalar',
      tensor: new ort.Tensor('float32', Float32Array.from([f]), [])
    },
    {
      kind: 'float32',
      rank: 'vec1',
      tensor: new ort.Tensor('float32', Float32Array.from([f]), [1])
    },
    {
      kind: 'int64',
      rank: 'scalar',
      tensor: new ort.Tensor('int64', BigInt64Array.from([bi]), [])
    },
    {
      kind: 'int64',
      rank: 'vec1',
      tensor: new ort.Tensor('int64', BigInt64Array.from([bi]), [1])
    }
  ]
}

let cachedTimestep: { kind: TimestepKind; rank: TimestepRank } | null = null

async function runUnet(
  latents: Float32Array,
  latentShape: number[],
  timestep: number,
  encoderHidden: Float32Array,
  encoderBatch: number,
  encoderSeq: number,
  encoderDim: number
): Promise<Float32Array> {
  if (!unet || !ort) throw new Error('unet 未初始化')
  const sample = new ort.Tensor('float32', latents, latentShape)
  const enc = new ort.Tensor('float32', encoderHidden, [
    encoderBatch,
    encoderSeq,
    encoderDim
  ])
  const sampleName = feedName(unet, ['sample', 'latent_sample'], 0)
  const tName = feedName(unet, ['timestep', 'time_step'], 1)
  const encName = feedName(unet, ['encoder_hidden_states'], 2)

  const candidates = makeTimestepCandidates(timestep)
  let ordered = candidates
  if (cachedTimestep) {
    const hit = candidates.filter(
      (x) => x.kind === cachedTimestep!.kind && x.rank === cachedTimestep!.rank
    )
    const rest = candidates.filter(
      (x) => !(x.kind === cachedTimestep!.kind && x.rank === cachedTimestep!.rank)
    )
    ordered = [...hit, ...rest]
  }

  let lastErr: unknown
  for (const { kind, rank, tensor: tTensor } of ordered) {
    try {
      const out = await unet.run({
        [sampleName]: sample,
        [tName]: tTensor,
        [encName]: enc
      })
      const first = out[unet.outputNames[0]!]
      if (!first || !(first.data instanceof Float32Array)) {
        throw new Error('unet 输出无效')
      }
      cachedTimestep = { kind, rank }
      return first.data as Float32Array
    } catch (err) {
      lastErr = err
      const msg = err instanceof Error ? err.message : String(err)
      // 类型/形状/广播不匹配则试下一个
      if (
        !/data type|shape|dimension|Expected|Actual|broadcast|Gemm|time_proj|Resize|Memcpy/i.test(
          msg
        )
      ) {
        throw err
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr))
}

async function decodeLatents(
  latents: Float32Array,
  height: number,
  width: number,
  outputPath: string
): Promise<void> {
  if (!vaeDecoder || !ort) throw new Error('vae_decoder 未初始化')
  const h = Math.floor(height / 8)
  const w = Math.floor(width / 8)
  if (h < 8 || w < 8 || height % 8 !== 0 || width % 8 !== 0) {
    throw new Error(`分辨率须为 8 的倍数（当前 ${width}×${height}）`)
  }
  const expect = 4 * h * w
  if (latents.length !== expect) {
    throw new Error(`潜空间尺寸不匹配：期望 ${expect}，实际 ${latents.length}`)
  }
  const scaled = new Float32Array(latents.length)
  for (let i = 0; i < latents.length; i++) {
    const v = latents[i]! / VAE_SCALING_FACTOR
    scaled[i] = Number.isFinite(v) ? v : 0
  }
  const tensor = new ort.Tensor('float32', scaled, [1, 4, h, w])
  const feeds: Record<string, OrtTensor> = {}
  feeds[feedName(vaeDecoder, ['latent_sample', 'sample'], 0)] = tensor
  let out: Record<string, OrtTensor>
  try {
    out = await vaeDecoder.run(feeds)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // 若会话误挂到 DML，热切换到纯 CPU 再解一次
    if (/Resize|Memcpy|Dml|dml|Status Message/i.test(msg)) {
      send({ type: 'progress', percent: 90, message: 'VAE 改用 CPU 重试…' })
      vaeDecoder = await createSession(join(modelDir, 'vae_decoder', 'model.onnx'), {
        forceCpu: true
      })
      out = await vaeDecoder.run(feeds)
    } else {
      throw err
    }
  }
  const first = out[vaeDecoder.outputNames[0]!]
  if (!first || !(first.data instanceof Float32Array)) {
    throw new Error('vae_decoder 输出无效')
  }
  const data = first.data as Float32Array
  // NCHW [-1,1] → RGB
  const rgb = Buffer.alloc(height * width * 3)
  const plane = height * width
  for (let i = 0; i < plane; i++) {
    const r = Math.min(255, Math.max(0, Math.round((data[i]! / 2 + 0.5) * 255)))
    const g = Math.min(255, Math.max(0, Math.round((data[plane + i]! / 2 + 0.5) * 255)))
    const b = Math.min(255, Math.max(0, Math.round((data[plane * 2 + i]! / 2 + 0.5) * 255)))
    rgb[i * 3] = r
    rgb[i * 3 + 1] = g
    rgb[i * 3 + 2] = b
  }
  mkdirSync(dirname(outputPath), { recursive: true })
  const sharp = (await import('sharp')).default
  await sharp(rgb, { raw: { width, height, channels: 3 } }).png().toFile(outputPath)
}

async function encodeImageLatents(
  imagePath: string,
  width: number,
  height: number,
  rand: () => number
): Promise<Float32Array> {
  if (!vaeEncoder || !ort) throw new Error('当前模型不支持图生图（无 vae_encoder）')
  const sharp = (await import('sharp')).default
  const { data } = await sharp(imagePath)
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const nchw = new Float32Array(3 * height * width)
  const plane = height * width
  for (let i = 0; i < plane; i++) {
    nchw[i] = (data[i * 3]! / 255) * 2 - 1
    nchw[plane + i] = (data[i * 3 + 1]! / 255) * 2 - 1
    nchw[plane * 2 + i] = (data[i * 3 + 2]! / 255) * 2 - 1
  }
  const tensor = new ort.Tensor('float32', nchw, [1, 3, height, width])
  const feeds: Record<string, OrtTensor> = {}
  feeds[feedName(vaeEncoder, ['sample', 'images'], 0)] = tensor
  const out = await vaeEncoder.run(feeds)
  const first = out[vaeEncoder.outputNames[0]!]
  if (!first || !(first.data instanceof Float32Array)) {
    throw new Error('vae_encoder 输出无效')
  }
  // 部分 encoder 输出 mean+logvar（8 通道）或直接 4 通道 latents
  const raw = first.data as Float32Array
  const latentPlane = (height / 8) * (width / 8)
  const latents = new Float32Array(4 * latentPlane)
  if (raw.length >= 8 * latentPlane) {
    // diagonal Gaussian: mean + logvar
    for (let c = 0; c < 4; c++) {
      for (let i = 0; i < latentPlane; i++) {
        const mean = raw[c * latentPlane + i]!
        const logvar = raw[(c + 4) * latentPlane + i]!
        const std = Math.exp(0.5 * Math.min(10, Math.max(-10, logvar)))
        const eps = randn(1, rand)[0]!
        latents[c * latentPlane + i] = (mean + std * eps) * VAE_SCALING_FACTOR
      }
    }
  } else {
    for (let i = 0; i < latents.length; i++) {
      latents[i] = raw[i]! * VAE_SCALING_FACTOR
    }
  }
  return latents
}

async function handleGenerate(msg: Extract<Incoming, { type: 'generate' }>): Promise<void> {
  if (!modelId || !tokenizer || !textEncoder || !unet || !vaeDecoder) {
    throw new Error('本地生图 worker 未初始化')
  }
  const {
    id,
    prompt,
    negativePrompt,
    width,
    height,
    steps,
    guidanceScale,
    seed,
    referenceImagePath,
    strength,
    outputPath
  } = msg

  const rand = setSeed(seed >>> 0)
  // SD-Turbo / Realistic Vision / epiCRealism（官方建议）用 Euler；有反向词时 guidance>0 走 CFG
  const useEuler = modelId != null && EULER_MODELS.has(modelId)
  const useCfg = guidanceScale > 1e-3
  send({ type: 'progress', id, percent: 5, message: '编码提示词…' })

  const promptText = (prompt || '').trim()
  const condEmb = await encodePrompt(promptText)
  // CLIP hidden: typically [1, 77, 768]
  const encoderSeq = 77
  const encoderDim = Math.floor(condEmb.length / encoderSeq)
  if (encoderDim < 768 || condEmb.length % encoderSeq !== 0) {
    throw new Error(
      `text_encoder 输出形状异常（len=${condEmb.length}），请确认模型文件完整`
    )
  }
  let encoderHidden = condEmb
  let encoderBatch = 1
  if (useCfg) {
    const uncond = await encodePrompt(negativePrompt || '')
    encoderHidden = concatEmbeddings(uncond, condEmb)
    encoderBatch = 2
  }

  const latentH = height / 8
  const latentW = width / 8
  const latentLen = 4 * latentH * latentW
  // Turbo 建议 1–4 步；RV6 Euler 走完整步数（约 20–30）
  const inferSteps =
    modelId === 'sd-turbo'
      ? Math.max(1, Math.min(4, steps || 4))
      : Math.max(1, steps || 20)
  let timesteps = makeTimesteps(inferSteps)
  let latents: Float32Array

  if (referenceImagePath && modelId != null && IMG2IMG_MODELS.has(modelId)) {
    send({ type: 'progress', id, percent: 12, message: '编码参考图…' })
    const init = await encodeImageLatents(referenceImagePath, width, height, rand)
    const s = typeof strength === 'number' ? Math.min(1, Math.max(0.05, strength)) : 0.75
    const tStart = Math.max(1, Math.floor(s * timesteps.length))
    timesteps = timesteps.slice(0, tStart)
    const noise = randn(latentLen, rand)
    const initT = timesteps[0] ?? 999
    latents = addNoise(init, noise, initT)
  } else {
    latents = randn(latentLen, rand)
    if (useEuler) {
      // EulerDiscrete：初始噪声需乘 init_noise_sigma（首步 sigma）
      const sigma0 = sigmaAt(timesteps[0] ?? 999)
      for (let i = 0; i < latents.length; i++) latents[i] = latents[i]! * sigma0
    }
  }

  for (let i = 0; i < timesteps.length; i++) {
    const t = timesteps[i]!
    const next = i + 1 < timesteps.length ? timesteps[i + 1]! : -1
    const pct = 15 + Math.round((i / Math.max(1, timesteps.length)) * 70)
    send({
      type: 'progress',
      id,
      percent: pct,
      message: `去噪 ${i + 1}/${timesteps.length}…`
    })

    // Euler 需 scale_model_input；DDIM 直接喂 latents
    const scaled = useEuler ? scaleModelInput(latents, t) : latents
    let latentIn = scaled
    let latentShape = [1, 4, latentH, latentW]
    if (useCfg) {
      const doubled = new Float32Array(latentLen * 2)
      doubled.set(scaled, 0)
      doubled.set(scaled, latentLen)
      latentIn = doubled
      latentShape = [2, 4, latentH, latentW]
    }

    let noisePred = await runUnet(
      latentIn,
      latentShape,
      t,
      encoderHidden,
      encoderBatch,
      encoderSeq,
      encoderDim
    )
    if (useCfg) noisePred = applyCfg(noisePred, guidanceScale)
    latents = useEuler
      ? eulerDiscreteStep(noisePred, t, latents, next)
      : ddimStep(noisePred, t, latents, next)
  }

  send({ type: 'progress', id, percent: 90, message: '解码图像…' })
  await decodeLatents(latents, height, width, outputPath)
  send({ type: 'ok', id })
}

process.on('message', (raw: Incoming) => {
  void (async () => {
    try {
      if (!raw || typeof raw !== 'object') return
      if (raw.type === 'shutdown') {
        textEncoder = null
        unet = null
        vaeDecoder = null
        vaeEncoder = null
        process.exit(0)
        return
      }
      if (raw.type === 'init') {
        await handleInit(raw.modelId, raw.modelDir, raw.preferGpu)
        return
      }
      if (raw.type === 'generate') {
        await handleGenerate(raw)
      }
    } catch (err) {
      const id =
        raw && typeof raw === 'object' && 'id' in raw ? (raw as { id?: string }).id : undefined
      send({
        type: 'error',
        id,
        message: err instanceof Error ? err.message : String(err)
      })
    }
  })()
})
