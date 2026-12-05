import {
  AI_VIDEO_INPUT_MODE_LABELS,
  AI_VIDEO_OMNI_TASK_LABELS,
  resolveVideoModelParams
} from '../../../../shared/ai-video-params'
import type {
  AiVideoInputMode,
  AiVideoModelParams,
  AiVideoOmniTaskType
} from '../../../../shared/types'
import { baseName } from '../../utils/filePaths'

export interface AiVideoParamFieldsProps {
  params: AiVideoModelParams | undefined
  busy: boolean
  inputMode: AiVideoInputMode
  onInputModeChange: (mode: AiVideoInputMode) => void
  imagePath: string | null
  onImagePathChange: (path: string | null) => void
  lastFramePath: string | null
  onLastFramePathChange: (path: string | null) => void
  referenceImagePaths: string[]
  onReferenceImagePathsChange: (paths: string[]) => void
  referenceVideoPath: string | null
  onReferenceVideoPathChange: (path: string | null) => void
  referenceAudioPath: string | null
  onReferenceAudioPathChange: (path: string | null) => void
  omniTaskType: AiVideoOmniTaskType
  onOmniTaskTypeChange: (t: AiVideoOmniTaskType) => void
  durationSec: number
  onDurationSecChange: (n: number) => void
  aspectRatio: string
  onAspectRatioChange: (v: string) => void
  resolution: string
  onResolutionChange: (v: string) => void
  mode: string
  onModeChange: (v: string) => void
}

export function AiVideoParamFields(props: AiVideoParamFieldsProps): React.JSX.Element {
  const p = resolveVideoModelParams(props.params)
  const lockAdaptive =
    props.inputMode === 'omni' &&
    (props.omniTaskType === 'edit' || props.omniTaskType === 'extend')
  const lockDurationAuto = props.inputMode === 'omni' && props.omniTaskType === 'edit'
  const hideAspect =
    props.inputMode === 'first_frame' ||
    props.inputMode === 'first_last_frame' ||
    lockAdaptive ||
    p.aspectRatios.length === 0
  const maxRefImages = p.refs.maxReferenceImages ?? 4

  return (
    <>
      {p.inputModes.length > 1 ? (
        <div className="field">
          <label htmlFor="ai-vid-input-mode">输入模式</label>
          <select
            id="ai-vid-input-mode"
            value={props.inputMode}
            disabled={props.busy}
            onChange={(e) => props.onInputModeChange(e.target.value as AiVideoInputMode)}
          >
            {p.inputModes.map((m) => (
              <option key={m} value={m}>
                {AI_VIDEO_INPUT_MODE_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {props.inputMode === 'first_frame' || props.inputMode === 'first_last_frame' ? (
        <div className="field">
          <label>首帧参考图{props.inputMode === 'first_last_frame' ? '（必选）' : ''}</label>
          <FileRow
            path={props.imagePath}
            busy={props.busy}
            placeholder="未选择"
            onPick={() =>
              void window.wanmeiAPI.openImageDialog().then((path) => path && props.onImagePathChange(path))
            }
            onClear={() => props.onImagePathChange(null)}
          />
        </div>
      ) : null}

      {props.inputMode === 'first_last_frame' ? (
        <div className="field">
          <label>尾帧参考图（必选）</label>
          <FileRow
            path={props.lastFramePath}
            busy={props.busy}
            placeholder="未选择"
            onPick={() =>
              void window.wanmeiAPI
                .openImageDialog()
                .then((path) => path && props.onLastFramePathChange(path))
            }
            onClear={() => props.onLastFramePathChange(null)}
          />
        </div>
      ) : null}

      {props.inputMode === 'omni' ? (
        <>
          {p.omniTaskTypes?.length ? (
            <div className="field">
              <label htmlFor="ai-vid-omni-type">全模态任务类型</label>
              <select
                id="ai-vid-omni-type"
                value={props.omniTaskType}
                disabled={props.busy}
                onChange={(e) =>
                  props.onOmniTaskTypeChange(e.target.value as AiVideoOmniTaskType)
                }
              >
                {p.omniTaskTypes.map((t) => (
                  <option key={t} value={t}>
                    {AI_VIDEO_OMNI_TASK_LABELS[t]}
                  </option>
                ))}
              </select>
              {lockAdaptive || lockDurationAuto ? (
                <p className="field-hint">
                  {props.omniTaskType === 'edit'
                    ? '编辑任务：比例固定 adaptive，时长由模型自动匹配参考视频。'
                    : '延长任务：比例固定 adaptive，需提供参考视频。'}
                </p>
              ) : null}
            </div>
          ) : null}

          {p.refs.referenceImage ? (
            <div className="field">
              <label>参考图（最多 {maxRefImages} 张）</label>
              <div className="field__row">
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={props.busy || props.referenceImagePaths.length >= maxRefImages}
                  onClick={() =>
                    void window.wanmeiAPI.openImagesDialog().then((paths) => {
                      if (!paths.length) return
                      const next = [...props.referenceImagePaths, ...paths].slice(0, maxRefImages)
                      props.onReferenceImagePathsChange(next)
                    })
                  }
                >
                  添加
                </button>
                {props.referenceImagePaths.length ? (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={props.busy}
                    onClick={() => props.onReferenceImagePathsChange([])}
                  >
                    清空
                  </button>
                ) : null}
              </div>
              {props.referenceImagePaths.length ? (
                <ul className="field-hint" style={{ marginTop: 8, paddingLeft: 18 }}>
                  {props.referenceImagePaths.map((path) => (
                    <li key={path}>
                      {baseName(path)}{' '}
                      <button
                        type="button"
                        className="btn btn--ghost"
                        disabled={props.busy}
                        onClick={() =>
                          props.onReferenceImagePathsChange(
                            props.referenceImagePaths.filter((x) => x !== path)
                          )
                        }
                      >
                        移除
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {p.refs.referenceVideo ? (
            <div className="field">
              <label>
                参考视频
                {props.omniTaskType === 'edit' || props.omniTaskType === 'extend'
                  ? '（必选）'
                  : '（可选）'}
              </label>
              <FileRow
                path={props.referenceVideoPath}
                busy={props.busy}
                placeholder="未选择"
                onPick={() =>
                  void window.wanmeiAPI
                    .openVideoDialog()
                    .then((path) => path && props.onReferenceVideoPathChange(path))
                }
                onClear={() => props.onReferenceVideoPathChange(null)}
              />
            </div>
          ) : null}

          {p.refs.referenceAudio ? (
            <div className="field">
              <label>参考音频（可选）</label>
              <FileRow
                path={props.referenceAudioPath}
                busy={props.busy}
                placeholder="未选择"
                onPick={() =>
                  void window.wanmeiAPI
                    .openAudioDialog()
                    .then((path) => path && props.onReferenceAudioPathChange(path))
                }
                onClear={() => props.onReferenceAudioPathChange(null)}
              />
            </div>
          ) : null}
        </>
      ) : null}

      <div className="field__row">
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="ai-vid-dur">
            时长
            {p.durationSec.allowAuto ? '（秒，可选智能）' : `（秒，${p.durationSec.min}–${p.durationSec.max}）`}
          </label>
          {p.durationSec.allowAuto ? (
            <select
              id="ai-vid-dur"
              value={lockDurationAuto ? -1 : props.durationSec}
              disabled={props.busy || lockDurationAuto}
              onChange={(e) => props.onDurationSecChange(Number(e.target.value))}
            >
              <option value={-1}>智能（由模型决定）</option>
              {Array.from(
                { length: p.durationSec.max - p.durationSec.min + 1 },
                (_, i) => p.durationSec.min + i
              ).map((sec) => (
                <option key={sec} value={sec}>
                  {sec} 秒
                </option>
              ))}
            </select>
          ) : (
            <input
              id="ai-vid-dur"
              type="number"
              min={p.durationSec.min}
              max={p.durationSec.max}
              value={props.durationSec}
              disabled={props.busy}
              onChange={(e) => {
                const v = Number(e.target.value) || p.durationSec.default
                props.onDurationSecChange(
                  Math.min(p.durationSec.max, Math.max(p.durationSec.min, v))
                )
              }}
            />
          )}
        </div>

        {!hideAspect ? (
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-vid-ratio">比例</label>
            <select
              id="ai-vid-ratio"
              value={props.aspectRatio}
              disabled={props.busy}
              onChange={(e) => props.onAspectRatioChange(e.target.value)}
            >
              {p.aspectRatios.map((r) => (
                <option key={r} value={r}>
                  {r === 'adaptive' ? 'adaptive（自动）' : r}
                </option>
              ))}
            </select>
          </div>
        ) : lockAdaptive ? (
          <div className="field" style={{ flex: 1 }}>
            <label>比例</label>
            <input type="text" value="adaptive" readOnly disabled />
          </div>
        ) : null}

        {p.resolutions?.length ? (
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-vid-res">分辨率</label>
            <select
              id="ai-vid-res"
              value={props.resolution}
              disabled={props.busy}
              onChange={(e) => props.onResolutionChange(e.target.value)}
            >
              {p.resolutions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {p.modes?.length ? (
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-vid-mode">清晰度</label>
            <select
              id="ai-vid-mode"
              value={props.mode}
              disabled={props.busy}
              onChange={(e) => props.onModeChange(e.target.value)}
            >
              {p.modes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
    </>
  )
}

function FileRow(props: {
  path: string | null
  busy: boolean
  placeholder: string
  onPick: () => void
  onClear: () => void
}): React.JSX.Element {
  return (
    <div className="field__row">
      <input type="text" value={props.path || ''} readOnly placeholder={props.placeholder} />
      <button type="button" className="btn btn--secondary" disabled={props.busy} onClick={props.onPick}>
        选择
      </button>
      {props.path ? (
        <button type="button" className="btn btn--ghost" disabled={props.busy} onClick={props.onClear}>
          清除
        </button>
      ) : null}
    </div>
  )
}
