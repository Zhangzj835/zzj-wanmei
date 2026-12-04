import { useCallback, useEffect, useState } from 'react'
import type { TaskHistoryEntry } from '../../../../shared/types'
import { baseName } from '../../utils/filePaths'
import {
  formatHistoryTime,
  historyOutputPaths,
  historyOutputText,
  summarizeHistoryInput
} from './aiHistoryUtils'

export function AiHistoryPanel(props: {
  tool: string
  /** 生成成功后递增，用于刷新列表 */
  refreshKey?: number
  onRestore?: (entry: TaskHistoryEntry) => void
}): React.JSX.Element {
  const { tool, refreshKey = 0, onRestore } = props
  const [items, setItems] = useState<TaskHistoryEntry[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const list = await window.wanmeiAPI.listTaskHistory()
    setItems(list.filter((e) => e.tool === tool))
  }, [tool])

  useEffect(() => {
    void reload()
  }, [reload, refreshKey])

  if (!items.length) {
    return (
      <section className="panel">
        <h2 className="panel__title">生成历史</h2>
        <p className="field-hint">暂无记录。成功或失败的生成都会保存在这里，含输入与输出。</p>
      </section>
    )
  }

  return (
    <section className="panel">
      <h2 className="panel__title">生成历史</h2>
      <ul className="file-list ai-history-list" aria-label="生成历史">
        {items.map((entry) => {
          const summary = summarizeHistoryInput(entry.input)
          const open = expandedId === entry.id
          const paths = historyOutputPaths(entry)
          const textOut = historyOutputText(entry.output)
          const ok = entry.successCount > 0
          return (
            <li key={entry.id} className="file-list__item ai-history-item">
              <div className="file-list__main">
                <div className="file-list__name">
                  {ok ? '成功' : '失败'} · {formatHistoryTime(entry.finishedAt)}
                </div>
                <div className="file-list__meta">
                  {summary || entry.label}
                  {entry.error ? ` · ${entry.error}` : ''}
                </div>
                {open ? (
                  <div className="ai-history-detail">
                    {entry.input ? (
                      <div className="ai-history-block">
                        <div className="ai-history-block__title">输入</div>
                        <pre className="ai-history-pre">{JSON.stringify(entry.input, null, 2)}</pre>
                      </div>
                    ) : null}
                    {entry.output ? (
                      <div className="ai-history-block">
                        <div className="ai-history-block__title">输出</div>
                        {textOut ? (
                          <pre className="ai-history-pre">{textOut}</pre>
                        ) : (
                          <pre className="ai-history-pre">{JSON.stringify(entry.output, null, 2)}</pre>
                        )}
                      </div>
                    ) : null}
                    {entry.error && !entry.output ? (
                      <div className="ai-history-block">
                        <div className="ai-history-block__title">错误</div>
                        <pre className="ai-history-pre">{entry.error}</pre>
                      </div>
                    ) : null}
                    {paths.length ? (
                      <ul className="ai-history-paths">
                        {paths.map((p) => (
                          <li key={p}>
                            <span title={p}>{baseName(p)}</span>
                            <button
                              type="button"
                              className="btn btn--ghost"
                              onClick={() => void window.wanmeiAPI.showItemInFolder(p)}
                            >
                              打开位置
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="ai-history-actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setExpandedId(open ? null : entry.id)}
                >
                  {open ? '收起' : '详情'}
                </button>
                {onRestore && entry.input ? (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => onRestore(entry)}
                  >
                    填入
                  </button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
