import {
  clampImageCount,
  resolveImageModelParams
} from '../../../../shared/ai-image-params'
import type { AiImageModelParams } from '../../../../shared/types'
import { baseName } from '../../utils/filePaths'

export interface AiImageParamFieldsProps {
  params: AiImageModelParams | undefined
  busy: boolean
  negativePrompt: string
  onNegativePromptChange: (v: string) => void
  size: string
  onSizeChange: (v: string) => void
  n: number
  onNChange: (n: number) => void
  seed: string
  onSeedChange: (v: string) => void
  quality: string
  onQualityChange: (v: string) => void
  style: string
  onStyleChange: (v: string) => void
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
  const showQuality = Boolean(p.qualities?.length)
  const showStyle = Boolean(p.styles?.length)
  const showRefMode = maxRefs > 0 && Boolean(p.refModes?.length)
  const showTransparent = Boolean(p.transparentBackground)
  const nLocked = p.n.min === p.n.max

  return (
    <>
      {showNeg ? (
        <div className="field">
          <label htmlFor="ai-img-neg">负面提示（可选）</label>
          <input
            id="ai-img-neg"
            value={props.negativePrompt}
            onChange={(e) => props.onNegativePromptChange(e.target.value)}
            disabled={props.busy}
            placeholder="不希望出现的元素…"
          />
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

      <div className="field__row">
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="ai-img-size">尺寸 / 分辨率</label>
          <select
            id="ai-img-size"
            value={props.size}
            onChange={(e) => props.onSizeChange(e.target.value)}
            disabled={props.busy}
          >
            {p.sizes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="ai-img-n">
            张数
            {nLocked ? `（固定 ${p.n.max}）` : `（${p.n.min}–${p.n.max}）`}
          </label>
          <input
            id="ai-img-n"
            type="number"
            min={p.n.min}
            max={p.n.max}
            value={props.n}
            disabled={props.busy || nLocked}
            onChange={(e) =>
              props.onNChange(clampImageCount(Number(e.target.value) || p.n.default, p))
            }
          />
        </div>
      </div>

      {showQuality || showStyle ? (
        <div className="field__row">
          {showQuality ? (
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="ai-img-quality">画质</label>
              <select
                id="ai-img-quality"
                value={props.quality}
                disabled={props.busy}
                onChange={(e) => props.onQualityChange(e.target.value)}
              >
                {(p.qualities || []).map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {showStyle ? (
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="ai-img-style">风格</label>
              <select
                id="ai-img-style"
                value={props.style}
                disabled={props.busy}
                onChange={(e) => props.onStyleChange(e.target.value)}
              >
                {(p.styles || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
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
