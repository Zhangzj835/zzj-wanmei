import { useEffect, useRef } from 'react'

/**
 * 会话输入区：上方文本，下方配置芯片行（对齐产品稿）。
 */
export function AiComposerBox(props: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** 禁用输入框与「更多」等控件（忙碌 / 无 Key） */
  disabled?: boolean
  /** 仅禁用发送（如本地模型未下载仍可先写提示词） */
  submitDisabled?: boolean
  onSubmit: () => void
  /** 模块标签，如「配音生成」 */
  moduleLabel: string
  /** 模型芯片内容（通常放 AiModelSelect 的精简触发器） */
  modelChip: React.ReactNode
  /** 栏内独立参数芯片（尺寸 / 张数等） */
  barChips?: React.ReactNode
  /** 「更多」展开后的复杂参数面板 */
  paramsPanel?: React.ReactNode
  paramsOpen?: boolean
  onParamsOpenChange?: (open: boolean) => void
  /** 「更多」按钮是否显示小圆点（如已选参考图） */
  moreDot?: boolean
  /** 发送前预估花费文案 */
  costEstimate?: string | null
  costEstimateTitle?: string
  /** 左侧附加（如附件） */
  leadingActions?: React.ReactNode
  /** 右侧主操作（发送 / 取消） */
  trailingActions?: React.ReactNode
  footerHint?: React.ReactNode
  status?: React.ReactNode
}): React.JSX.Element {
  const {
    value,
    onChange,
    placeholder,
    disabled,
    submitDisabled,
    onSubmit,
    moduleLabel,
    modelChip,
    barChips,
    paramsPanel,
    paramsOpen = false,
    onParamsOpenChange,
    moreDot,
    costEstimate,
    costEstimateTitle,
    leadingActions,
    trailingActions,
    footerHint,
    status
  } = props

  const moreRef = useRef<HTMLDivElement>(null)
  const showMore = Boolean(paramsPanel)

  useEffect(() => {
    if (!paramsOpen) return
    function onDoc(e: MouseEvent): void {
      if (!moreRef.current?.contains(e.target as Node)) {
        onParamsOpenChange?.(false)
      }
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') onParamsOpenChange?.(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [paramsOpen, onParamsOpenChange])

  return (
    <div className="ai-composer">
      <div className="ai-composer__box">
        <textarea
          className="ai-composer__input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          rows={3}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              if (!disabled && !submitDisabled) onSubmit()
            }
          }}
        />
        <div className="ai-composer__bar">
          <div className="ai-composer__bar-left">
            {leadingActions}
            <span className="ai-composer__module-chip" title={moduleLabel}>
              {moduleLabel}
            </span>
            <div className="ai-composer__model-chip">{modelChip}</div>
            {barChips}
            {showMore ? (
              <div className="ai-composer__more" ref={moreRef}>
                <button
                  type="button"
                  className={`ai-composer__param-chip${paramsOpen ? ' is-open' : ''}`}
                  disabled={disabled}
                  aria-expanded={paramsOpen}
                  onClick={() => onParamsOpenChange?.(!paramsOpen)}
                >
                  <span className="ai-composer__param-chip-text">更多</span>
                  {moreDot ? <span className="ai-composer__more-dot" aria-hidden /> : null}
                  <span className="ai-composer__chevron" aria-hidden>
                    ›
                  </span>
                </button>
                {paramsOpen ? (
                  <div className="ai-composer__more-popover">{paramsPanel}</div>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="ai-composer__bar-right">
            {trailingActions}
            {costEstimate ? (
              <span className="ai-composer__cost" title={costEstimateTitle || '按厂商公开价约算，以实际账单为准'}>
                {costEstimate}
              </span>
            ) : null}
            <button
              type="button"
              className="btn btn--primary ai-composer__send"
              disabled={disabled || submitDisabled || !value.trim()}
              onClick={onSubmit}
            >
              <span className="ai-composer__send-icon" aria-hidden>
                ↑
              </span>
              发送
            </button>
          </div>
        </div>
      </div>
      {footerHint ? <div className="ai-composer__hint">{footerHint}</div> : null}
      {status}
    </div>
  )
}
