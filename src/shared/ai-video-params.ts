import type { AiVideoInputMode, AiVideoModelParams, AiVideoOmniTaskType } from './types'

export const AI_VIDEO_INPUT_MODE_LABELS: Record<AiVideoInputMode, string> = {
  text: '文生视频',
  first_frame: '首帧图生',
  first_last_frame: '首尾帧',
  omni: '全模态参考'
}

export const AI_VIDEO_OMNI_TASK_LABELS: Record<AiVideoOmniTaskType, string> = {
  auto: '自动判定',
  reference: '参考生视频',
  edit: '视频编辑',
  extend: '视频延长'
}

/** 无 catalog params 时的兜底（兼容旧模型项） */
export const DEFAULT_AI_VIDEO_MODEL_PARAMS: AiVideoModelParams = {
  durationSec: { min: 4, max: 15, default: 5 },
  aspectRatios: ['16:9', '9:16', '1:1'],
  refs: { firstFrame: true },
  inputModes: ['text', 'first_frame']
}

export function resolveVideoModelParams(params?: AiVideoModelParams | null): AiVideoModelParams {
  return params || DEFAULT_AI_VIDEO_MODEL_PARAMS
}

export function clampVideoDurationSec(
  sec: number | undefined,
  params: AiVideoModelParams
): number {
  if (sec === -1 && params.durationSec.allowAuto) return -1
  const n = sec ?? params.durationSec.default
  if (n < params.durationSec.min) return params.durationSec.min
  if (n > params.durationSec.max) return params.durationSec.max
  return Math.round(n)
}
