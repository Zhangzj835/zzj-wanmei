import { useEffect, useState } from 'react'
import { MarkdownPreview } from '../../components/MarkdownPreview'
import { baseName } from '../../utils/filePaths'
import { isTextDocPath } from './aiHistoryUtils'

/**
 * 历史详情中的文案输出：优先用已存 markdown；否则从 .md/.txt 路径读文件预览。
 */
export function HistoryTextOutput(props: {
  markdown?: string | null
  text?: string | null
  docPaths?: string[]
}): React.JSX.Element | null {
  const { markdown, text, docPaths = [] } = props
  const inlineMd = markdown?.trim() ? markdown : null
  const inlineText = !inlineMd && text?.trim() ? text : null
  const loadPath = !inlineMd && !inlineText ? docPaths.find(isTextDocPath) : undefined

  const [loaded, setLoaded] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(loadPath))
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!loadPath) {
      setLoaded(null)
      setLoadError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    void window.wanmeiAPI
      .readTextFile(loadPath)
      .then((content) => {
        if (!cancelled) {
          setLoaded(content)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded(null)
          setLoadError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [loadPath])

  const body = inlineMd || inlineText || loaded
  const asMarkdown = Boolean(inlineMd || loadPath || (loaded && loadPath))
  const openPath = loadPath || docPaths[0]

  async function copyBody(): Promise<void> {
    if (!body) return
    await navigator.clipboard.writeText(body)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  if (!body && !loading && !loadError && !openPath) return null

  return (
    <div className="ai-history-text-output">
      {body || openPath ? (
        <div className="ai-history-text-output__toolbar">
          {body ? (
            <button type="button" className="btn btn--secondary" onClick={() => void copyBody()}>
              {copied ? '已复制' : '复制'}
            </button>
          ) : null}
          {openPath ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void window.wanmeiAPI.showItemInFolder(openPath)}
            >
              打开位置
            </button>
          ) : null}
          {openPath ? (
            <span className="ai-history-media__name" title={openPath}>
              {baseName(openPath)}
            </span>
          ) : null}
        </div>
      ) : null}
      {loading ? <p className="field-hint">正在读取文案…</p> : null}
      {loadError ? (
        <p className="field-hint" role="alert">
          无法读取文案文件：{loadError}
        </p>
      ) : null}
      {body ? (
        asMarkdown ? (
          <MarkdownPreview source={body} />
        ) : (
          <pre className="ai-history-pre">{body}</pre>
        )
      ) : null}
    </div>
  )
}
