import type { AiImageModelParams, AiImageSizeOption } from './types'

const FALLBACK_SIZES: AiImageSizeOption[] = [
  { id: '1024x1024', label: '1024×1024' },
  { id: '1792x1024', label: '1792×1024' },
  { id: '1024x1792', label: '1024×1792' }
]

/** 无 catalog params 时的兜底（兼容旧模型项 / 账号代理） */
export const DEFAULT_AI_IMAGE_MODEL_PARAMS: AiImageModelParams = {
  sizes: FALLBACK_SIZES,
  defaultSize: '1024x1024',
  n: { min: 1, max: 4, default: 1 },
  negativePrompt: true,
  seed: false,
  maxReferenceImages: 0,
  sizeField: 'size'
}

export function resolveImageModelParams(params?: AiImageModelParams | null): AiImageModelParams {
  if (!params) return DEFAULT_AI_IMAGE_MODEL_PARAMS
  const sizes = params.sizes?.length ? params.sizes : FALLBACK_SIZES
  const defaultSize =
    params.defaultSize && sizes.some((s) => s.id === params.defaultSize)
      ? params.defaultSize
      : sizes[0].id
  return {
    ...DEFAULT_AI_IMAGE_MODEL_PARAMS,
    ...params,
    sizes,
    defaultSize,
    n: {
      min: params.n?.min ?? 1,
      max: Math.max(params.n?.max ?? 1, params.n?.min ?? 1),
      default: params.n?.default ?? params.n?.min ?? 1
    }
  }
}

export function clampImageCount(n: number | undefined, params: AiImageModelParams): number {
  const v = n ?? params.n.default
  if (v < params.n.min) return params.n.min
  if (v > params.n.max) return params.n.max
  return Math.round(v)
}

export function pickImageSize(requested: string | undefined, params: AiImageModelParams): string {
  if (requested && params.sizes.some((s) => s.id === requested)) return requested
  return params.defaultSize
}

/** 合并单张与多张参考图字段，并按模型上限截断 */
export function resolveReferenceImagePaths(
  req: { referenceImagePath?: string; referenceImagePaths?: string[] },
  max: number
): string[] {
  if (max <= 0) return []
  const fromList = Array.isArray(req.referenceImagePaths) ? req.referenceImagePaths : []
  const single = req.referenceImagePath ? [req.referenceImagePath] : []
  const merged = [...fromList, ...single.filter((p) => !fromList.includes(p))]
  return merged.filter(Boolean).slice(0, max)
}
