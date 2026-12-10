import { useEffect, useRef } from 'react'
import type { AiConversationAttachment, AiConversationMessage } from '../../../../shared/types'
import { MarkdownPreview } from '../../components/MarkdownPreview'
import { baseName } from '../../utils/filePaths'
import { toMediaSrc } from '../../utils/mediaSrc'

export function AiConversationMessages(props: {
  messages: AiConversationMessage[]
  busy?: boolean
  statusMsg?: string
  percent?: number
  onUseAsReference?: (path: string, kind: AiConversationAttachment['kind']) => void
  onOpenPath?: (path: string) => void
  footerActions?: (message: AiConversationMessage) => React.ReactNode
}): React.JSX.Element {
  const {
    messages,
    busy,
    statusMsg,
    percent,
    onUseAsReference,
    onOpenPath,
    footerActions
  } = props
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, busy, percent])

  if (!messages.length && !busy) {
    return (
      <div className="ai-conv-empty">
        <div className="ai-conv-empty__glow" aria-hidden />
        <div className="ai-conv-empty__card">
          <div className="ai-conv-empty__badge">会话记忆已开启</div>
          <h3 className="ai-conv-empty__title">从一句话开始创作</h3>
          <p className="ai-conv-empty__desc">
            在下方输入选题或提示词。同一会话内的修改会记住上下文，可多轮打磨结果。
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="ai-conv-messages" role="log" aria-live="polite">
      {messages.map((m) => (
        <article
          key={m.id}
          className={`ai-conv-bubble ai-conv-bubble--${m.role}${m.error ? ' ai-conv-bubble--error' : ''}`}
        >
          <div className="ai-conv-bubble__head">
            <span
              className={`ai-conv-avatar ai-conv-avatar--${m.role === 'user' ? 'user' : 'assistant'}`}
              aria-hidden
            >
              {m.role === 'user' ? '你' : 'AI'}
            </span>
            <div className="ai-conv-bubble__meta">
              {m.role === 'user' ? '你' : m.role === 'assistant' ? '助手' : '系统'}
            </div>
          </div>
          <div className="ai-conv-bubble__body">
            {m.role === 'assistant' && m.generation?.markdown ? (
              <MarkdownPreview source={m.generation.markdown} className="md-preview--result" />
            ) : (
              <div className="ai-conv-bubble__text">{m.content}</div>
            )}
            {m.generation?.prompt && m.generation.rewrittenFrom ? (
              <details className="ai-conv-prompt-detail">
                <summary>本轮实际提示词</summary>
                <pre>{m.generation.prompt}</pre>
              </details>
            ) : null}
            {m.attachments?.length ? (
              <ul className="ai-conv-attachments">
                {m.attachments.map((a) => (
                  <li key={`${a.kind}:${a.path}`}>{baseName(a.path)}</li>
                ))}
              </ul>
            ) : null}
            {renderMedia(m, onUseAsReference, onOpenPath)}
            {footerActions?.(m)}
          </div>
        </article>
      ))}
      {busy ? (
        <article className="ai-conv-bubble ai-conv-bubble--assistant ai-conv-bubble--pending">
          <div className="ai-conv-bubble__head">
            <span className="ai-conv-avatar ai-conv-avatar--assistant" aria-hidden>
              AI
            </span>
            <div className="ai-conv-bubble__meta">助手</div>
          </div>
          <div className="ai-conv-bubble__body">
            <div className="ai-conv-typing">
              <span />
              <span />
              <span />
            </div>
            <div className="ai-conv-bubble__text ai-conv-bubble__text--muted">
              {statusMsg || '生成中…'}
              {typeof percent === 'number' ? ` · ${Math.round(percent)}%` : ''}
            </div>
          </div>
        </article>
      ) : null}
      <div ref={endRef} />
    </div>
  )
}

function renderMedia(
  m: AiConversationMessage,
  onUseAsReference?: (path: string, kind: AiConversationAttachment['kind']) => void,
  onOpenPath?: (path: string) => void
): React.ReactNode {
  const paths =
    m.generation?.outputPaths ||
    (m.generation?.outputPath ? [m.generation.outputPath] : [])
  if (!paths.length) return null

  return (
    <div className="ai-conv-media">
      {paths.map((p) => {
        const lower = p.toLowerCase()
        const isVideo = /\.(mp4|webm|mov|mkv)$/i.test(lower)
        const isImage = /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)
        const isAudio = /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(lower)
        const kind: AiConversationAttachment['kind'] = isVideo
          ? 'video'
          : isImage
            ? 'image'
            : isAudio
              ? 'audio'
              : 'file'
        return (
          <figure key={p} className="ai-conv-media__item">
            {isImage ? (
              <img src={toMediaSrc(p)} alt={baseName(p)} className="ai-conv-media__img" />
            ) : isVideo ? (
              <video controls src={toMediaSrc(p)} className="ai-conv-media__video" />
            ) : isAudio ? (
              <audio controls src={toMediaSrc(p)} className="ai-conv-media__audio" />
            ) : (
              <div className="ai-conv-media__file">{baseName(p)}</div>
            )}
            <div className="ai-conv-media__actions">
              {onOpenPath ? (
                <button type="button" className="btn btn--ghost" onClick={() => onOpenPath(p)}>
                  打开位置
                </button>
              ) : null}
              {onUseAsReference && (isImage || isVideo) ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => onUseAsReference(p, kind)}
                >
                  用作参考
                </button>
              ) : null}
            </div>
          </figure>
        )
      })}
    </div>
  )
}
