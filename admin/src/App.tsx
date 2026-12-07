import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api, getToken, setToken, type ModelRow, type UserRow } from './api'

function useAuthGate(): boolean {
  return Boolean(getToken())
}

function Shell({ children }: { children: React.ReactNode }): React.JSX.Element {
  const loc = useLocation()
  const nav = useNavigate()
  return (
    <div className="layout">
      <aside className="side">
        <h1>万媒管理</h1>
        <nav>
          <Link className={loc.pathname === '/' ? 'active' : ''} to="/">
            用户
          </Link>
          <Link className={loc.pathname.startsWith('/models') ? 'active' : ''} to="/models">
            模型
          </Link>
          <Link className={loc.pathname.startsWith('/usage') ? 'active' : ''} to="/usage">
            用量
          </Link>
          <Link className={loc.pathname.startsWith('/ledger') ? 'active' : ''} to="/ledger">
            流水
          </Link>
        </nav>
        <p style={{ marginTop: '2rem' }}>
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setToken(null)
              nav('/login')
            }}
          >
            退出
          </button>
        </p>
      </aside>
      <main className="main">{children}</main>
    </div>
  )
}

function LoginPage(): React.JSX.Element {
  const nav = useNavigate()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('admin123')
  const [err, setErr] = useState('')
  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setErr('')
    try {
      const res = await api<{ accessToken: string; role: string }>('/v1/auth/login', {
        method: 'POST',
        json: { username, password }
      })
      if (res.role !== 'admin') throw new Error('需要管理员账号')
      setToken(res.accessToken)
      nav('/')
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : String(ex))
    }
  }
  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={(e) => void submit(e)}>
        <h2>管理后台登录</h2>
        <p className="muted">使用管理员账号登录（默认 admin / admin123）</p>
        <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="密码"
          />
          <button type="submit">登录</button>
        </div>
        {err ? <p className="err">{err}</p> : null}
      </form>
    </div>
  )
}

function UsersPage(): React.JSX.Element {
  const [users, setUsers] = useState<UserRow[]>([])
  const [err, setErr] = useState('')
  const [form, setForm] = useState({ username: '', password: '', displayName: '', balance: '0' })

  async function reload(): Promise<void> {
    const res = await api<{ data: UserRow[] }>('/admin/api/users')
    setUsers(res.data)
  }

  useEffect(() => {
    void reload().catch((e) => setErr(e instanceof Error ? e.message : String(e)))
  }, [])

  async function createUser(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    await api('/admin/api/users', {
      method: 'POST',
      json: {
        username: form.username,
        password: form.password,
        displayName: form.displayName || form.username,
        balance: Number(form.balance) || 0
      }
    })
    setForm({ username: '', password: '', displayName: '', balance: '0' })
    await reload()
  }

  async function doRecharge(id: string): Promise<void> {
    const raw = window.prompt('充值积分数', '1000')
    if (!raw) return
    const amount = Number(raw)
    if (!Number.isInteger(amount) || amount <= 0) {
      setErr('金额须为正整数')
      return
    }
    await api(`/admin/api/users/${id}/recharge`, { method: 'POST', json: { amount } })
    await reload()
  }

  async function toggleStatus(u: UserRow): Promise<void> {
    await api(`/admin/api/users/${u.userId}`, {
      method: 'PATCH',
      json: { status: u.status === 'active' ? 'disabled' : 'active' }
    })
    await reload()
  }

  return (
    <div>
      <h2>用户与充值</h2>
      {err ? <p className="err">{err}</p> : null}
      <form className="card row" onSubmit={(e) => void createUser(e)}>
        <input
          placeholder="用户名"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          required
        />
        <input
          placeholder="密码"
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />
        <input
          placeholder="昵称"
          value={form.displayName}
          onChange={(e) => setForm({ ...form, displayName: e.target.value })}
        />
        <input
          placeholder="初始余额"
          value={form.balance}
          onChange={(e) => setForm({ ...form, balance: e.target.value })}
        />
        <button type="submit">开户</button>
      </form>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>用户名</th>
              <th>昵称</th>
              <th>角色</th>
              <th>状态</th>
              <th>余额</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.userId}>
                <td>{u.username}</td>
                <td>{u.displayName}</td>
                <td>{u.role}</td>
                <td>{u.status}</td>
                <td>{u.balance}</td>
                <td className="row">
                  <button type="button" onClick={() => void doRecharge(u.userId)}>
                    充值
                  </button>
                  <button className="secondary" type="button" onClick={() => void toggleStatus(u)}>
                    {u.status === 'active' ? '停用' : '启用'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ModelsPage(): React.JSX.Element {
  const [models, setModels] = useState<ModelRow[]>([])
  const [err, setErr] = useState('')

  async function reload(): Promise<void> {
    const res = await api<{ data: ModelRow[] }>('/admin/api/models')
    setModels(res.data)
  }

  useEffect(() => {
    void reload().catch((e) => setErr(e instanceof Error ? e.message : String(e)))
  }, [])

  async function toggle(m: ModelRow): Promise<void> {
    await api(`/admin/api/models/${m.id}`, {
      method: 'PATCH',
      json: { enabled: !m.enabled }
    })
    await reload()
  }

  async function editPrice(m: ModelRow): Promise<void> {
    const raw = window.prompt('单价（整数积分）', String(m.unitPrice))
    if (raw == null) return
    const unitPrice = Number(raw)
    if (!Number.isInteger(unitPrice) || unitPrice < 0) {
      setErr('单价无效')
      return
    }
    await api(`/admin/api/models/${m.id}`, { method: 'PATCH', json: { unitPrice } })
    await reload()
  }

  return (
    <div>
      <h2>模型与单价</h2>
      {err ? <p className="err">{err}</p> : null}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>modelId</th>
              <th>名称</th>
              <th>能力</th>
              <th>上游</th>
              <th>单价</th>
              <th>计费</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.id}>
                <td>{m.modelId}</td>
                <td>{m.label}</td>
                <td>{m.capability}</td>
                <td>
                  {m.upstreamProvider}/{m.upstreamModel}
                </td>
                <td>{m.unitPrice}</td>
                <td>{m.unitType}</td>
                <td>{m.enabled ? '启用' : '停用'}</td>
                <td className="row">
                  <button type="button" onClick={() => void editPrice(m)}>
                    改价
                  </button>
                  <button className="secondary" type="button" onClick={() => void toggle(m)}>
                    {m.enabled ? '停用' : '启用'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function UsagePage(): React.JSX.Element {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])
  useEffect(() => {
    void api<{ data: Array<Record<string, unknown>> }>('/admin/api/usage').then((r) => setRows(r.data))
  }, [])
  return (
    <div>
      <h2>用量任务</h2>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th>能力</th>
              <th>模型</th>
              <th>状态</th>
              <th>费用</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.id)}>
                <td>{String(r.createdAt)}</td>
                <td>
                  {String((r.user as { username?: string } | undefined)?.username || r.userId)}
                </td>
                <td>{String(r.capability)}</td>
                <td>{String(r.modelId || '-')}</td>
                <td>{String(r.status)}</td>
                <td>{String(r.costFinal ?? r.costEstimated)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function LedgerPage(): React.JSX.Element {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])
  useEffect(() => {
    void api<{ data: Array<Record<string, unknown>> }>('/admin/api/ledger').then((r) => setRows(r.data))
  }, [])
  return (
    <div>
      <h2>积分流水</h2>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th>变动</th>
              <th>余额</th>
              <th>原因</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.id)}>
                <td>{String(r.createdAt)}</td>
                <td>
                  {String((r.user as { username?: string } | undefined)?.username || r.userId)}
                </td>
                <td>{String(r.delta)}</td>
                <td>{String(r.balanceAfter)}</td>
                <td>{String(r.reason)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Private({ children }: { children: React.ReactNode }): React.JSX.Element {
  if (!useAuthGate()) return <Navigate to="/login" replace />
  return <Shell>{children}</Shell>
}

export function App(): React.JSX.Element {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <Private>
            <UsersPage />
          </Private>
        }
      />
      <Route
        path="/models"
        element={
          <Private>
            <ModelsPage />
          </Private>
        }
      />
      <Route
        path="/usage"
        element={
          <Private>
            <UsagePage />
          </Private>
        }
      />
      <Route
        path="/ledger"
        element={
          <Private>
            <LedgerPage />
          </Private>
        }
      />
    </Routes>
  )
}
