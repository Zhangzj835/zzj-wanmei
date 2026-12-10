import type { AiConversationSummary } from '../../../../shared/types'

export function AiConversationLayout(props: {
  title: string
  description: string
  summaries: AiConversationSummary[]
  activeId: string | null
  onSelect: (id: string) => void
  onCreate: () => void
  onRename: (id: string) => void
  onDelete: (id: string) => void
  /** @deprecated 配置已移至输入框下方；保留兼容 */
  toolbar?: React.ReactNode
  banner?: React.ReactNode
  composer: React.ReactNode
  children: React.ReactNode
  historyPanel?: React.ReactNode
}): React.JSX.Element {
  const {
    title,
    description,
    summaries,
    activeId,
    onSelect,
    onCreate,
    onRename,
    onDelete,
    banner,
    composer,
    children,
    historyPanel
  } = props

  return (
    <div className="ai-conv-page">
      <header className="page-header ai-conv-page__header">
        <h1 className="page-header__title">{title}</h1>
        <p className="page-header__desc">{description}</p>
      </header>

      {banner}

      <div className="ai-conv-shell">
        <aside className="ai-conv-sidebar" aria-label="会话列表">
          <div className="ai-conv-sidebar__head">
            <div>
              <h2 className="ai-conv-sidebar__title">会话</h2>
              <p className="ai-conv-sidebar__count">{summaries.length} 个对话</p>
            </div>
            <button type="button" className="btn btn--primary ai-conv-sidebar__new" onClick={onCreate}>
              新建
            </button>
          </div>
          {summaries.length === 0 ? (
            <div className="ai-conv-sidebar__empty">
              <div className="ai-conv-sidebar__empty-icon" aria-hidden>
                ✦
              </div>
              <p>暂无会话</p>
              <p className="field-hint">点击「新建」开始一轮创作</p>
            </div>
          ) : (
            <ul className="ai-conv-sidebar__list">
              {summaries.map((s) => (
                <li key={s.id} className="ai-conv-sidebar__row">
                  <button
                    type="button"
                    className={`ai-conv-sidebar__item${activeId === s.id ? ' is-active' : ''}`}
                    onClick={() => onSelect(s.id)}
                  >
                    <span className="ai-conv-sidebar__item-title">{s.title}</span>
                    <span className="ai-conv-sidebar__item-meta">
                      {s.messageCount} 条 · {formatTime(s.updatedAt)}
                    </span>
                    {s.preview ? (
                      <span className="ai-conv-sidebar__item-preview">{s.preview}</span>
                    ) : null}
                  </button>
                  <div className="ai-conv-sidebar__item-actions">
                    <button
                      type="button"
                      className="ai-conv-icon-btn"
                      onClick={() => onRename(s.id)}
                      title="重命名"
                    >
                      改名
                    </button>
                    <button
                      type="button"
                      className="ai-conv-icon-btn ai-conv-icon-btn--danger"
                      onClick={() => onDelete(s.id)}
                      title="删除"
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="ai-conv-main">
          <div className="ai-conv-main__body">{children}</div>
          <div className="ai-conv-composer">{composer}</div>
        </div>
      </div>

      {historyPanel ? <div className="ai-conv-history">{historyPanel}</div> : null}
    </div>
  )
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}
