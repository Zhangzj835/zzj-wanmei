import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { allTools, matchTools, moduleLabels } from '../nav/tools'
import '../styles/components.css'

export function HomePage(): React.JSX.Element {
  const [query, setQuery] = useState('')
  const tools = useMemo(() => matchTools(query, allTools), [query])
  const hasQuery = query.trim().length > 0

  return (
    <div>
      <PageHeader
        title="总览"
        description="本地多媒体处理工具。在此搜索并进入视频、图片、音频能力；也可通过顶部 Tab 切换模块。"
      />

      <div className="home-search">
        <label className="home-search__label" htmlFor="home-tool-search">
          功能搜索
        </label>
        <input
          id="home-tool-search"
          className="home-search__input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索功能，例如：压缩、水印、封面、EXIF…"
          autoComplete="off"
        />
        {hasQuery ? (
          <p className="home-search__meta">
            找到 {tools.length} 项
            <button
              type="button"
              className="home-search__clear"
              onClick={() => setQuery('')}
            >
              清除
            </button>
          </p>
        ) : (
          <p className="home-search__meta">共 {allTools.length} 项功能</p>
        )}
      </div>

      {tools.length === 0 ? (
        <div className="home-empty" role="status">
          没有匹配「{query.trim()}」的功能，试试换个关键词。
        </div>
      ) : (
        <div className="home-grid">
          {tools.map((tool) => {
            const disabled = tool.module === 'audio'
            if (disabled) {
              return (
                <div
                  key={tool.to}
                  className="home-card home-card--disabled"
                  aria-disabled="true"
                >
                  <div className="home-card__eyebrow">{moduleLabels[tool.module]}</div>
                  <h2 className="home-card__title">{tool.title}</h2>
                  <p className="home-card__desc">{tool.desc}</p>
                </div>
              )
            }

            return (
              <Link key={tool.to} to={tool.to} className="home-card">
                <div className="home-card__eyebrow">{moduleLabels[tool.module]}</div>
                <h2 className="home-card__title">{tool.title}</h2>
                <p className="home-card__desc">{tool.desc}</p>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
