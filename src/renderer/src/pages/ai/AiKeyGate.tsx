import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function AiKeyGate({
  hasAnyKey,
  hint
}: {
  hasAnyKey: boolean
  /** 覆盖默认提示（如图片页可提示本地生图） */
  hint?: ReactNode
}): React.JSX.Element | null {
  if (hasAnyKey) return null
  return (
    <div className="status status--err" style={{ marginBottom: 12 }}>
      {hint || (
        <>
          尚未配置任何 AI API Key。请先到 <Link to="/settings">设置</Link> 填写自备 Key，或登录账号走代理。
        </>
      )}
    </div>
  )
}
