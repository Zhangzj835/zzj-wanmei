import type {
  AiImageGenerateRequest,
  AiImageModelParams,
  LocalImageModelId
} from '../../../../shared/types'
import type { AiBinaryResult, AiCatalogModel, AiProvider, AiRequestContext } from '../types'
import { AiError } from '../types'

const LOCAL_SIZES_512 = [
  { id: '512x512', label: '512×512（1:1）' },
  { id: '512x768', label: '512×768（竖图 / 半身）' },
  { id: '768x512', label: '768×512（横图）' },
  { id: '768x768', label: '768×768（人像）' }
]

const SD_TURBO_PARAMS: AiImageModelParams = {
  sizes: [{ id: '512x512', label: '512×512（1:1）' }],
  defaultSize: '512x512',
  n: { min: 1, max: 4, default: 1 },
  negativePrompt: true,
  seed: true,
  maxReferenceImages: 0,
  sizeField: 'size'
}

const SD15_PARAMS: AiImageModelParams = {
  sizes: LOCAL_SIZES_512.slice(0, 3),
  defaultSize: '512x512',
  n: { min: 1, max: 4, default: 1 },
  negativePrompt: true,
  seed: true,
  maxReferenceImages: 1,
  refModes: [{ id: 'repaint', label: '图生图（按强度重绘）' }],
  sizeField: 'size'
}

const RV6_PARAMS: AiImageModelParams = {
  sizes: LOCAL_SIZES_512,
  defaultSize: '512x768',
  n: { min: 1, max: 2, default: 1 },
  negativePrompt: true,
  seed: true,
  maxReferenceImages: 1,
  refModes: [{ id: 'repaint', label: '图生图（按强度重绘）' }],
  sizeField: 'size'
}

const EPIC_PARAMS: AiImageModelParams = {
  sizes: LOCAL_SIZES_512,
  defaultSize: '512x512',
  n: { min: 1, max: 2, default: 1 },
  negativePrompt: true,
  seed: true,
  maxReferenceImages: 1,
  refModes: [{ id: 'repaint', label: '图生图（按强度重绘）' }],
  sizeField: 'size'
}

const IMAGE_CATALOG: AiCatalogModel[] = [
  {
    id: 'realistic-vision-v6',
    label: 'Realistic Vision V6（人像推荐）',
    description:
      '本地 ONNX Realistic Vision V6：专精真实人像与摄影风，质量远优于 SD-Turbo。约 4.3GB；建议英文提示词 + 反向提示词，20–30 步。',
    features: [
      '真实人像 / 摄影风旗舰',
      '文生图 + 单张图生图',
      '反向提示词、随机种子',
      '推荐竖图 512×768 / 768×768',
      '提示词建议英文',
      '体积较大（约 4.3GB），出图较慢'
    ],
    params: RV6_PARAMS
  },
  {
    id: 'epicrealism',
    label: 'epiCRealism（场景写实）',
    description:
      '本地 ONNX epiCRealism：专精环境、风光、建筑与自然光影。约 4.3GB；场景类优先于人像向模型。建议英文提示词 + 反向提示词，25 步 CFG 7.5。',
    features: [
      '写实场景 / 风光建筑',
      '文生图 + 单张图生图',
      '反向提示词、随机种子',
      '推荐 512×512 / 768×512 横图',
      '提示词建议英文',
      '体积较大（约 4.3GB），出图较慢'
    ],
    params: EPIC_PARAMS
  },
  {
    id: 'sd-turbo',
    label: 'SD-Turbo（快速草稿）',
    description:
      '本地 ONNX SD-Turbo：少步快速出图，约 2.3GB。适合草稿；精美人像请改用 Realistic Vision V6，场景请改用 epiCRealism。',
    features: [
      '完全本地，无需 API Key',
      '尺寸固定 512×512',
      '一次最多 4 张',
      '速度快、画质一般',
      '提示词建议英文'
    ],
    params: SD_TURBO_PARAMS
  },
  {
    id: 'sd-1.5-fp16',
    label: 'SD 1.5 FP16（通用）',
    description:
      '本地 ONNX Stable Diffusion 1.5 FP16：约 2.1GB。通用文生图 / 图生图；人像不如 RV6，场景不如 epiCRealism。',
    features: [
      '完全本地，无需 API Key',
      '512 档多尺寸',
      '文生图 + 单张图生图',
      '反向提示词、随机种子'
    ],
    params: SD15_PARAMS
  }
]

function parseSize(size?: string): { width: number; height: number } {
  const raw = (size || '512x512').toLowerCase()
  const m = /^(\d+)x(\d+)$/.exec(raw)
  if (!m) return { width: 512, height: 512 }
  const width = Number(m[1])
  const height = Number(m[2])
  const w = Math.max(256, Math.min(768, Math.round(width / 8) * 8))
  const h = Math.max(256, Math.min(768, Math.round(height / 8) * 8))
  return { width: w, height: h }
}

function asModelId(model: string): LocalImageModelId {
  if (
    model === 'sd-turbo' ||
    model === 'sd-1.5-fp16' ||
    model === 'realistic-vision-v6' ||
    model === 'epicrealism'
  ) {
    return model
  }
  throw new AiError(`未知本地生图模型：${model}`, 'UNSUPPORTED')
}

function supportsImg2Img(modelId: LocalImageModelId): boolean {
  return (
    modelId === 'sd-1.5-fp16' ||
    modelId === 'realistic-vision-v6' ||
    modelId === 'epicrealism'
  )
}

export const localProvider: AiProvider = {
  id: 'local',
  label: '本地',
  capabilities: ['image'],
  defaultModels: { image: 'realistic-vision-v6' },
  defaultBaseUrl: '',
  modelCatalog: { image: IMAGE_CATALOG },

  async ping() {
    // 本地无网络探测
  },

  async generateImage(
    req: AiImageGenerateRequest,
    ctx: AiRequestContext
  ): Promise<{ images: AiBinaryResult[] }> {
    const { existsSync, mkdirSync, readFileSync } = await import('fs')
    const { join } = await import('path')
    const { app } = await import('electron')
    const { assertLocalImageModelReady } = await import('../local-image-model')
    const { getSharedLocalImageSession } = await import('../local-image-session')

    const modelId = asModelId(req.model)
    const modelDir = await assertLocalImageModelReady(modelId)
    const { width, height } = parseSize(req.size)
    const n = Math.max(1, Math.min(4, req.n ?? 1))
    const seedBase =
      typeof req.seed === 'number' && Number.isFinite(req.seed)
        ? Math.floor(req.seed)
        : Math.floor(Math.random() * 2 ** 31)

    const refs = [
      ...(req.referenceImagePaths || []),
      ...(req.referenceImagePath ? [req.referenceImagePath] : [])
    ].filter(Boolean)
    const refPath = supportsImg2Img(modelId) ? refs[0] : undefined
    if (refs.length && !supportsImg2Img(modelId)) {
      throw new AiError('当前本地模型不支持参考图（图生图）', 'UNSUPPORTED')
    }

    const hasNeg = Boolean(req.negativePrompt?.trim())
    let steps = 20
    let guidanceScale = 7.5
    if (modelId === 'sd-turbo') {
      steps = 4
      guidanceScale = hasNeg ? 2 : 0
    } else if (modelId === 'realistic-vision-v6' || modelId === 'epicrealism') {
      steps = 25
      guidanceScale = 7.5
    }

    const strength =
      typeof req.refStrength === 'number' && Number.isFinite(req.refStrength)
        ? Math.min(1, Math.max(0.05, req.refStrength))
        : 0.75

    const session = getSharedLocalImageSession()
    await session.ensureLoaded(modelId, modelDir)

    const tmpRoot = join(app.getPath('temp'), 'wanmei-local-image')
    if (!existsSync(tmpRoot)) mkdirSync(tmpRoot, { recursive: true })
    const images: AiBinaryResult[] = []

    for (let i = 0; i < n; i++) {
      const outPath = join(tmpRoot, `out_${Date.now()}_${i}.png`)
      await session.generate({
        modelId,
        modelDir,
        prompt: req.prompt,
        negativePrompt: req.negativePrompt,
        width,
        height,
        steps,
        guidanceScale,
        seed: seedBase + i,
        referenceImagePath: refPath,
        strength: refPath ? strength : undefined,
        outputPath: outPath,
        signal: ctx.signal
      })
      const bytes = readFileSync(outPath)
      images.push({ bytes, mime: 'image/png', ext: 'png' })
    }

    return { images }
  }
}
