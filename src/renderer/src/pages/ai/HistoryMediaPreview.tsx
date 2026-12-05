import { baseName } from '../../utils/filePaths'
import { toMediaSrc } from '../../utils/mediaSrc'
import { mediaKindFromPath } from './aiHistoryUtils'

export function HistoryMediaPreview(props: {
  path: string
  /** 已有文本正文时，非媒体文件只保留「打开位置」 */
  compactOther?: boolean
}): React.JSX.Element {
  const { path, compactOther = false } = props
  const kind = mediaKindFromPath(path)
  const src = toMediaSrc(path)

  if (kind === 'other' && compactOther) {
    return (
      <div className="ai-history-media ai-history-media--compact">
        <div className="ai-history-media__bar">
          <span className="ai-history-media__name" title={path}>
            {baseName(path)}
          </span>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => void window.wanmeiAPI.showItemInFolder(path)}
          >
            打开位置
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="ai-history-media">
      {kind === 'image' ? (
        <img className="ai-history-media__image" src={src} alt={baseName(path)} />
      ) : null}
      {kind === 'audio' ? <audio className="ai-history-media__audio" controls src={src} /> : null}
      {kind === 'video' ? <video className="ai-history-media__video" controls src={src} /> : null}
      {kind === 'other' ? (
        <p className="ai-history-media__fallback">{baseName(path)}</p>
      ) : null}
      <div className="ai-history-media__bar">
        <span className="ai-history-media__name" title={path}>
          {baseName(path)}
        </span>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => void window.wanmeiAPI.showItemInFolder(path)}
        >
          打开位置
        </button>
      </div>
    </div>
  )
}
