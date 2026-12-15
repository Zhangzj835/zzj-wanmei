/**
 * LaMa ONNX 推理子进程入口。主进程通过 fork 启动，勿在主线程直接跑 ORT。
 *
 * 协议：
 *   { type:'init', modelPath }
 *   { type:'inpaint', id, imagePath, maskPath, outputPath }  // 512×512 PNG
 *   { type:'shutdown' }
 * 回复：
 *   { type:'ready' } | { type:'ok', id } | { type:'error', id?, message }
 *
 * onnxruntime-node 必须外置 require，不可被 rollup 打进 chunk。
 */
import { createRequire } from 'module'

const require = createRequire(__filename)
const SIZE = 512

type OrtModule = typeof import('onnxruntime-node')
type Incoming =
  | { type: 'init'; modelPath: string }
  | { type: 'inpaint'; id: string; imagePath: string; maskPath: string; outputPath: string }
  | { type: 'shutdown' }

let session: import('onnxruntime-node').InferenceSession | null = null
let ort: OrtModule | null = null

function send(msg: Record<string, unknown>): void {
  if (typeof process.send === 'function') process.send(msg)
}

function loadOrt(): OrtModule {
  // 同步 require，走 Node 模块解析到外置的 onnxruntime-node
  return require('onnxruntime-node') as OrtModule
}

function clampByte(v: number): number {
  if (v < 0) return 0
  if (v > 255) return 255
  return Math.round(v)
}

function pngRgbToNchwFloat01(rgb: Buffer, w: number, h: number): Float32Array {
  const out = new Float32Array(3 * h * w)
  const plane = h * w
  for (let i = 0; i < plane; i++) {
    const o = i * 3
    out[i] = rgb[o]! / 255
    out[plane + i] = rgb[o + 1]! / 255
    out[plane * 2 + i] = rgb[o + 2]! / 255
  }
  return out
}

function maskLToFloat(maskL: Buffer, w: number, h: number): Float32Array {
  const out = new Float32Array(h * w)
  for (let i = 0; i < w * h; i++) out[i] = maskL[i]! > 127 ? 1 : 0
  return out
}

function nchwOutToRgb(data: Float32Array, w: number, h: number): Buffer {
  const plane = h * w
  let max = 0
  for (let i = 0; i < data.length; i++) max = Math.max(max, data[i]!)
  const scale = max > 1.5 ? 1 : 255
  const rgb = Buffer.alloc(plane * 3)
  for (let i = 0; i < plane; i++) {
    const o = i * 3
    rgb[o] = clampByte(data[i]! * scale)
    rgb[o + 1] = clampByte(data[plane + i]! * scale)
    rgb[o + 2] = clampByte(data[plane * 2 + i]! * scale)
  }
  return rgb
}

async function loadRgb512(path: string): Promise<Buffer> {
  const sharp = (await import('sharp')).default
  const { data, info } = await sharp(path)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== SIZE || info.height !== SIZE) {
    throw new Error(`期望 ${SIZE}×${SIZE}，得到 ${info.width}×${info.height}`)
  }
  if (info.channels === 3) return data
  const rgb = Buffer.alloc(SIZE * SIZE * 3)
  for (let i = 0; i < SIZE * SIZE; i++) {
    const s = i * info.channels
    rgb[i * 3] = data[s]!
    rgb[i * 3 + 1] = data[s + Math.min(1, info.channels - 1)]!
    rgb[i * 3 + 2] = data[s + Math.min(2, info.channels - 1)]!
  }
  return rgb
}

async function loadMask512(path: string): Promise<Buffer> {
  const sharp = (await import('sharp')).default
  const { data, info } = await sharp(path)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== SIZE || info.height !== SIZE) {
    throw new Error(`期望 mask ${SIZE}×${SIZE}`)
  }
  if (info.channels === 1) return data
  const gray = Buffer.alloc(SIZE * SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) gray[i] = data[i * info.channels]!
  return gray
}

async function handleInit(modelPath: string): Promise<void> {
  ort = loadOrt()
  session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all'
  })
  send({ type: 'ready' })
}

async function handleInpaint(
  id: string,
  imagePath: string,
  maskPath: string,
  outputPath: string
): Promise<void> {
  if (!session || !ort) throw new Error('LaMa session 未初始化')
  const rgb = await loadRgb512(imagePath)
  const mask = await loadMask512(maskPath)
  const imageTensor = new ort.Tensor('float32', pngRgbToNchwFloat01(rgb, SIZE, SIZE), [
    1,
    3,
    SIZE,
    SIZE
  ])
  const maskTensor = new ort.Tensor('float32', maskLToFloat(mask, SIZE, SIZE), [1, 1, SIZE, SIZE])

  const feeds: Record<string, import('onnxruntime-node').Tensor> = {}
  const names = session.inputNames
  if (names.length >= 2) {
    feeds[names[0]!] = imageTensor
    feeds[names[1]!] = maskTensor
  } else {
    feeds.image = imageTensor
    feeds.mask = maskTensor
  }

  const out = await session.run(feeds)
  const first = out[session.outputNames[0]!]
  if (!first || !(first.data instanceof Float32Array)) {
    throw new Error('LaMa 输出无效')
  }
  const outRgb = nchwOutToRgb(first.data as Float32Array, SIZE, SIZE)
  const sharp = (await import('sharp')).default
  await sharp(outRgb, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .png()
    .toFile(outputPath)
  send({ type: 'ok', id })
}

process.on('message', (raw: Incoming) => {
  void (async () => {
    try {
      if (!raw || typeof raw !== 'object') return
      if (raw.type === 'shutdown') {
        session = null
        process.exit(0)
        return
      }
      if (raw.type === 'init') {
        await handleInit(raw.modelPath)
        return
      }
      if (raw.type === 'inpaint') {
        await handleInpaint(raw.id, raw.imagePath, raw.maskPath, raw.outputPath)
      }
    } catch (err) {
      const id = raw && typeof raw === 'object' && 'id' in raw ? (raw as { id?: string }).id : undefined
      send({
        type: 'error',
        id,
        message: err instanceof Error ? err.message : String(err)
      })
    }
  })()
})
