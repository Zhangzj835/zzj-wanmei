import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import type { AuthSession } from '../../../shared/types'
import './AppShell.css'

const navItems = [
  { to: '/', label: '总览', end: true },
  { to: '/video/resolution', label: '改分辨率' },
  { to: '/video/compress', label: '视频压缩' },
  { to: '/video/clone', label: '克隆视频' },
  { to: '/image', label: '图片（即将推出）', disabled: false },
  { to: '/audio', label: '音频（即将推出）', disabled: false }
]

export function AppShell(): React.JSX.Element {
  const [session, setSession] = useState<AuthSession | null>(null)

  useEffect(() => {
    void window.wanmeiAPI.getSession().then(setSession)
  }, [])

  return (
    <div className="shell">
      <aside className="shell__sidebar" aria-label="主导航">
        <div className="shell__brand">
          <div className="shell__logo" aria-hidden="true" />
          <div>
            <div className="shell__title">万媒</div>
            <div className="shell__subtitle">多媒体工具台</div>
          </div>
        </div>

        <nav className="shell__nav">
          <p className="shell__section">视频</p>
          {navItems.slice(0, 4).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `shell__link${isActive ? ' shell__link--active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <p className="shell__section">更多</p>
          {navItems.slice(4).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `shell__link shell__link--muted${isActive ? ' shell__link--active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="shell__account">
          <div className="shell__account-name">{session?.displayName ?? '访客'}</div>
          <button type="button" className="shell__account-btn" disabled title="后续版本开放">
            账户登录（预留）
          </button>
        </div>
      </aside>

      <main className="shell__main">
        <Outlet />
      </main>
    </div>
  )
}
