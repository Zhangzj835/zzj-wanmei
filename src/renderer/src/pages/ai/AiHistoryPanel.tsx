import { useCallback, useEffect, useState } from 'react'
import type { TaskHistoryEntry } from '../../../../shared/types'
import {
  formatHistoryTime,
  historyMediaPaths,
  historyOutputMarkdown,
  historyOutputText,
  historyTextDocPaths,
  isPathOnlyOutput,
  summarizeHistoryInput
} from './aiHistoryUtils'
import { HistoryMediaPreview } from './HistoryMediaPreview'
import { HistoryTextOutput } from './HistoryTextOutput'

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
          const mediaPaths = historyMediaPaths(entry)
          const docPaths = historyTextDocPaths(entry)
          const mdOut = historyOutputMarkdown(entry.output)
          const textOut = historyOutputText(entry.output)
          const pathOnly = isPathOnlyOutput(entry.output)
          const hasTextOut = Boolean(mdOut || textOut || docPaths.length)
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
                    {hasTextOut || mediaPaths.length || (entry.output && !pathOnly) ? (
                      <div className="ai-history-block">
                        <div className="ai-history-block__title">输出</div>
                        {hasTextOut ? (
                          <HistoryTextOutput
                            markdown={mdOut}
                            text={mdOut ? null : textOut}
                            docPaths={docPaths}
                          />
                        ) : null}
                        {mediaPaths.length ? (
                          <div className="ai-history-media-list">
                            {mediaPaths.map((p) => (
                              <HistoryMediaPreview key={p} path={p} />
                            ))}
                          </div>
                        ) : null}
                        {!hasTextOut && !mediaPaths.length && entry.output && !pathOnly ? (
                          <pre className="ai-history-pre">
                            {JSON.stringify(entry.output, null, 2)}
                          </pre>
                        ) : null}
                      </div>
                    ) : null}
                    {entry.error && !entry.output ? (
                      <div className="ai-history-block">
                        <div className="ai-history-block__title">错误</div>
                        <pre className="ai-history-pre">{entry.error}</pre>
                      </div>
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
