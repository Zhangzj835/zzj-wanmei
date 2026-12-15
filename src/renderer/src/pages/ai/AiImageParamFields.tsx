import {
  DEFAULT_NEGATIVE_PROMPT,
  resolveImageModelParams
} from '../../../../shared/ai-image-params'
import type { AiImageModelParams } from '../../../../shared/types'
import { baseName } from '../../utils/filePaths'

export interface AiImageParamFieldsProps {
  params: AiImageModelParams | undefined
  busy: boolean
  /** full：全部字段；more：仅复杂项（栏内芯片已展示尺寸/张数/画质/风格） */
  variant?: 'full' | 'more'
  negativePrompt: string
  onNegativePromptChange: (v: string) => void
  seed: string
  onSeedChange: (v: string) => void
  referenceImagePaths: string[]
  onReferenceImagePathsChange: (paths: string[]) => void
  refMode: string
  onRefModeChange: (v: string) => void
  refStrength: number
  onRefStrengthChange: (n: number) => void
  transparentBackground: boolean
  onTransparentBackgroundChange: (v: boolean) => void
}

export function AiImageParamFields(props: AiImageParamFieldsProps): React.JSX.Element {
  const p = resolveImageModelParams(props.params)
  const maxRefs = p.maxReferenceImages ?? 0
  const showNeg = p.negativePrompt !== false
  const showSeed = Boolean(p.seed)
  const showRefMode = maxRefs > 0 && Boolean(p.refModes?.length)
  const showTransparent = Boolean(p.transparentBackground)

  return (
    <>
      {showNeg ? (
        <div className="field">
          <div className="field__row" style={{ alignItems: 'center', marginBottom: 6 }}>
            <label htmlFor="ai-img-neg" style={{ marginBottom: 0 }}>
              反向提示词
            </label>
            <button
              type="button"
              className="btn btn--ghost"
              style={{ padding: '0 8px', minHeight: 28, fontSize: 12 }}
              disabled={props.busy}
              title="恢复系统默认反向提示词"
              onClick={() => props.onNegativePromptChange(DEFAULT_NEGATIVE_PROMPT)}
            >
              恢复默认
            </button>
          </div>
          <textarea
            id="ai-img-neg"
            value={props.negativePrompt}
            onChange={(e) => props.onNegativePromptChange(e.target.value)}
            disabled={props.busy}
            rows={3}
            placeholder="不希望出现的元素…（可点「恢复默认」填入系统预设）"
          />
          <p className="field-hint" style={{ marginTop: 6 }}>
            系统默认含 lowres、bad hands、watermark 等质量向负向词，可按需增删。
          </p>
        </div>
      ) : null}

      {maxRefs > 0 ? (
        <div className="field">
          <label>
            参考图（可选，最多 {maxRefs} 张）
            {maxRefs === 1 ? '' : ' · 多图融合'}
          </label>
          <div className="field__row">
            <button
              type="button"
              className="btn btn--secondary"
              disabled={props.busy || props.referenceImagePaths.length >= maxRefs}
              onClick={() =>
                void window.wanmeiAPI.openImagesDialog().then((paths) => {
                  if (!paths.length) return
                  const next = [...props.referenceImagePaths, ...paths].slice(0, maxRefs)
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
          ) : (
            <p className="field-hint" style={{ marginTop: 6 }}>
              上传参考图后，将按模型能力做图生图 / 风格或内容迁移。
            </p>
          )}
        </div>
      ) : null}

      {showRefMode && props.referenceImagePaths.length ? (
        <div className="field__row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-img-ref-mode">参考模式</label>
            <select
              id="ai-img-ref-mode"
              value={props.refMode}
              disabled={props.busy}
              onChange={(e) => props.onRefModeChange(e.target.value)}
            >
              {(p.refModes || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="ai-img-ref-strength">参考强度（{props.refStrength.toFixed(1)}）</label>
            <input
              id="ai-img-ref-strength"
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={props.refStrength}
              disabled={props.busy}
              onChange={(e) => props.onRefStrengthChange(Number(e.target.value))}
            />
          </div>
        </div>
      ) : null}

      {showSeed || showTransparent ? (
        <div className="field__row">
          {showSeed ? (
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="ai-img-seed">随机种子（可选）</label>
              <input
                id="ai-img-seed"
                type="number"
                value={props.seed}
                disabled={props.busy}
                placeholder="留空则随机"
                onChange={(e) => props.onSeedChange(e.target.value)}
              />
            </div>
          ) : null}
          {showTransparent ? (
            <div className="field" style={{ flex: 1, justifyContent: 'flex-end' }}>
              <label
                htmlFor="ai-img-transparent"
                className="field-hint"
                style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 22 }}
              >
                <input
                  id="ai-img-transparent"
                  type="checkbox"
                  checked={props.transparentBackground}
                  disabled={props.busy}
                  onChange={(e) => props.onTransparentBackgroundChange(e.target.checked)}
                />
                透明背景（RGBA）
              </label>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
