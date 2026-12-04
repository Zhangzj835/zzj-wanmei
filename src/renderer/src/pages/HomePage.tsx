import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import '../styles/components.css'

export function HomePage(): React.JSX.Element {
  return (
    <div>
      <PageHeader
        title="万媒"
        description="本地多媒体处理工具。第一版提供视频改分辨率与视频克隆；图片与音频工具将陆续开放。"
      />

      <div className="home-grid">
        <Link to="/video/resolution" className="home-card">
          <div className="home-card__eyebrow">视频</div>
          <h2 className="home-card__title">修改分辨率</h2>
          <p className="home-card__desc">支持批量；默认固定宽度并按原比例算高度（如 720×1280）。</p>
        </Link>

        <Link to="/video/clone" className="home-card">
          <div className="home-card__eyebrow">视频</div>
          <h2 className="home-card__title">克隆视频</h2>
          <p className="home-card__desc">支持批量克隆；改写元数据改变 MD5，尽量不重编码。</p>
        </Link>

        <div className="home-card home-card--disabled" aria-disabled="true">
          <div className="home-card__eyebrow">图片</div>
          <h2 className="home-card__title">即将推出</h2>
          <p className="home-card__desc">批量压缩、格式转换等能力预留中。</p>
        </div>

        <div className="home-card home-card--disabled" aria-disabled="true">
          <div className="home-card__eyebrow">音频</div>
          <h2 className="home-card__title">即将推出</h2>
          <p className="home-card__desc">转码、剪辑与音量处理将在后续版本加入。</p>
        </div>
      </div>
    </div>
  )
}
