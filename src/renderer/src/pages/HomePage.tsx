import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import '../styles/components.css'

export function HomePage(): React.JSX.Element {
  return (
    <div>
      <PageHeader
        title="万媒"
        description="本地多媒体处理工具。支持视频改分辨率、压缩与克隆；图片与音频工具将陆续开放。"
      />

      <div className="home-grid">
        <Link to="/video/resolution" className="home-card">
          <div className="home-card__eyebrow">视频</div>
          <h2 className="home-card__title">修改分辨率</h2>
          <p className="home-card__desc">批量改分辨率，可限制最大体积并自动二次压缩。</p>
        </Link>

        <Link to="/video/compress" className="home-card">
          <div className="home-card__eyebrow">视频</div>
          <h2 className="home-card__title">视频压缩</h2>
          <p className="home-card__desc">按目标体积或 CRF 质量批量压缩，支持 GPU 加速。</p>
        </Link>

        <Link to="/video/clone" className="home-card">
          <div className="home-card__eyebrow">视频</div>
          <h2 className="home-card__title">克隆视频</h2>
          <p className="home-card__desc">支持批量克隆；改写元数据改变 MD5，尽量不重编码。</p>
        </Link>

        <div className="home-card home-card--disabled" aria-disabled="true">
          <div className="home-card__eyebrow">图片 / 音频</div>
          <h2 className="home-card__title">即将推出</h2>
          <p className="home-card__desc">图片与音频工具入口已预留。</p>
        </div>
      </div>
    </div>
  )
}
