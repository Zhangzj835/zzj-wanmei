import { StrictMode, Component, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { installWanmeiBrowserMock } from './browser/wanmeiApiBrowserMock'
import App from './App'
import './styles/global.css'

/** 浏览器直连 Vite 时无 preload，先挂 mock 再渲染 */
installWanmeiBrowserMock()

class BootErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[wanmei] render error', error, info.componentStack)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
          <h1 style={{ fontSize: 18 }}>界面渲染失败</h1>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#b91c1c' }}>
            {this.state.error.message}
          </pre>
          <p style={{ color: '#64748b' }}>请查看开发者工具 Console，或重启 npm run dev。</p>
        </div>
      )
    }
    return this.props.children
  }
}

const el = document.getElementById('root')
if (!el) {
  throw new Error('#root not found')
}

try {
  createRoot(el).render(
    <StrictMode>
      <BootErrorBoundary>
        <HashRouter>
          <App />
        </HashRouter>
      </BootErrorBoundary>
    </StrictMode>
  )
} catch (err) {
  const message = err instanceof Error ? err.message : String(err)
  el.innerHTML = `<div style="padding:24px;font-family:system-ui,sans-serif"><h1>启动失败</h1><pre style="color:#b91c1c;white-space:pre-wrap">${message}</pre></div>`
  console.error('[wanmei] boot error', err)
}
