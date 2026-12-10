/**
 * 会话输入区：上方文本，下方配置芯片行（对齐产品稿）。
 */
export function AiComposerBox(props: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  onSubmit: () => void
  /** 模块标签，如「配音生成」 */
  moduleLabel: string
  /** 模型芯片内容（通常放 AiModelSelect 的精简触发器） */
  modelChip: React.ReactNode
  /** 参数芯片摘要文案 */
  paramsSummary: string
  /** 展开后的参数面板 */
  paramsPanel?: React.ReactNode
  paramsOpen?: boolean
  onParamsOpenChange?: (open: boolean) => void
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
    onSubmit,
    moduleLabel,
    modelChip,
    paramsSummary,
    paramsPanel,
    paramsOpen = false,
    onParamsOpenChange,
    leadingActions,
    trailingActions,
    footerHint,
    status
  } = props

  return (
    <div className="ai-composer">
      {paramsOpen && paramsPanel ? (
        <div className="ai-composer__params-panel">{paramsPanel}</div>
      ) : null}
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
              if (!disabled) onSubmit()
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
            <button
              type="button"
              className={`ai-composer__param-chip${paramsOpen ? ' is-open' : ''}`}
              disabled={disabled}
              onClick={() => onParamsOpenChange?.(!paramsOpen)}
            >
              <span className="ai-composer__param-chip-text">{paramsSummary}</span>
              <span className="ai-composer__chevron" aria-hidden>
                ›
              </span>
            </button>
          </div>
          <div className="ai-composer__bar-right">
            {trailingActions}
            <button
              type="button"
              className="btn btn--primary ai-composer__send"
              disabled={disabled || !value.trim()}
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
