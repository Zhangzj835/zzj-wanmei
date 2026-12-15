import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import type { AuthSession } from '../../../shared/types'
import wanmeiLogo from '../assets/wanmei-logo.svg'
import { isBrowserPreview } from '../browser/wanmeiApiBrowserMock'
import {
  audioTools,
  copyTools,
  getModuleFromPath,
  groupToolsBySection,
  imageTools,
  moduleDefaults,
  type ToolItem,
  type ToolModule,
  videoTools,
  workflowTools
} from '../nav/tools'
import { ShellIcon, type ShellIconName } from './shellIcons'
import './AppShell.css'

const moduleTabs: Array<{
  id: 'overview' | ToolModule
  label: string
  to: string
  icon: ShellIconName
}> = [
  { id: 'overview', label: '总览', to: '/', icon: 'overview' },
  { id: 'video', label: '视频', to: moduleDefaults.video, icon: 'video' },
  { id: 'image', label: '图片', to: moduleDefaults.image, icon: 'image' },
  { id: 'audio', label: '音频', to: moduleDefaults.audio, icon: 'audio' },
  { id: 'copy', label: '文案', to: moduleDefaults.copy, icon: 'copy' },
  { id: 'workflow', label: '工作流', to: moduleDefaults.workflow, icon: 'workflow' }
]

const sidebarByModule: Record<ToolModule, ToolItem[]> = {
  video: videoTools,
  image: imageTools,
  audio: audioTools,
  copy: copyTools,
  workflow: workflowTools
}

function accountInitial(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '访'
  return trimmed.charAt(0).toUpperCase()
}

export function AppShell(): React.JSX.Element {
  const [session, setSession] = useState<AuthSession | null>(null)
  const location = useLocation()
  const activeModule = useMemo(
    () => getModuleFromPath(location.pathname),
    [location.pathname]
  )
  const sidebarItems =
    activeModule === 'overview' ? [] : sidebarByModule[activeModule]
  const sidebarGroups = useMemo(() => {
    if (activeModule === 'overview' || sidebarItems.length === 0) return []
    return groupToolsBySection(sidebarItems, activeModule)
  }, [activeModule, sidebarItems])
  const showSidebar = sidebarItems.length > 0
  const displayName = session?.displayName ?? '访客'

  useEffect(() => {
    if (!window.wanmeiAPI?.getSession) return
    void window.wanmeiAPI.getSession().then(setSession).catch(() => undefined)
  }, [])

  return (
    <div className={`shell${showSidebar ? '' : ' shell--overview'}`}>
      {isBrowserPreview() ? (
        <div className="shell__browser-banner" role="status">
          浏览器预览模式：可浏览界面与会话列表；文件处理与 AI 生成请使用 Electron 窗口（npm run
          dev）。
        </div>
      ) : null}
      <header className="shell__top">
        <Link to="/" className="shell__brand" aria-label="万媒总览">
          <span className="shell__logo-wrap">
            <img className="shell__logo" src={wanmeiLogo} alt="" width={40} height={40} />
          </span>
          <div>
            <div className="shell__title">万媒</div>
            <div className="shell__subtitle">多媒体工具台</div>
          </div>
        </Link>

        <nav className="shell__tabs" aria-label="模块切换">
          {moduleTabs.map((tab) => {
            const isActive = activeModule === tab.id
            const to = isActive ? location.pathname : tab.to
            return (
              <Link
                key={tab.id}
                to={to}
                className={`shell__tab${isActive ? ' shell__tab--active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <ShellIcon name={tab.icon} className="shell__tab-icon" />
                <span>{tab.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="shell__account">
          <Link
            to="/settings"
            className="shell__icon-btn"
            title="本地设置与任务历史"
            aria-label="设置"
          >
            <ShellIcon name="settings" />
          </Link>
          <div className="shell__user-pill" title={displayName}>
            <span className="shell__user-avatar" aria-hidden>
              {accountInitial(displayName)}
            </span>
            <span className="shell__account-name">{displayName}</span>
          </div>
          <Link
            to="/settings"
            className="shell__account-btn"
            title="在设置中配置 Key 或登录账号代理"
          >
            账户 / AI Key
          </Link>
        </div>
      </header>

      <div className="shell__body">
        {showSidebar ? (
          <aside className="shell__sidebar" aria-label="功能导航">
            <nav className="shell__nav">
              {sidebarGroups.map((group, index) => (
                <div key={`${group.id}-${index}`} className="shell__group">
                  {group.label ? <p className="shell__section">{group.label}</p> : null}
                  {group.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `shell__link${isActive ? ' shell__link--active' : ''}`
                      }
                    >
                      <ShellIcon name={item.icon} className="shell__link-icon" />
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              ))}
            </nav>
          </aside>
        ) : null}

        <main className="shell__main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
