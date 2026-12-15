import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { ProviderIcon } from '../components/ProviderIcon'
import { baseName } from '../utils/filePaths'
import type {
  AiCredentialMode,
  AiProviderId,
  AiProviderStatus,
  AppConfig,
  AuthSession,
  TaskHistoryEntry,
  UserSettings
} from '../../../shared/types'
import {
  formatHistoryTime,
  historyMediaPaths,
  historyOutputMarkdown,
  historyOutputText,
  historyTextDocPaths,
  isPathOnlyOutput,
  summarizeHistoryInput
} from './ai/aiHistoryUtils'
import { HistoryMediaPreview } from './ai/HistoryMediaPreview'
import { HistoryTextOutput } from './ai/HistoryTextOutput'
import '../styles/components.css'

const KEY_DRAFT_IDS: AiProviderId[] = [
  'openai',
  'deepseek',
  'dashscope',
  'siliconflow',
  'kling',
  'volcengine'
]

export function SettingsPage(): React.JSX.Element {
  const [settings, setSettings] = useState<UserSettings>({
    defaultOutputDir: '',
    preferGpu: true,
    aiCredentialMode: 'preferUserKey',
    aiDefaultModels: {}
  })
  const [history, setHistory] = useState<TaskHistoryEntry[]>([])
  const [providers, setProviders] = useState<AiProviderStatus[]>([])
  const [keyDrafts, setKeyDrafts] = useState<Partial<Record<AiProviderId, string>>>({})
  const [config, setConfig] = useState<AppConfig>({ apiBaseUrl: '' })
  const [apiBaseDraft, setApiBaseDraft] = useState('')
  const [loginUser, setLoginUser] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [nickDraft, setNickDraft] = useState('')
  const [oldPass, setOldPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)
  const [pingingId, setPingingId] = useState<AiProviderId | null>(null)
  const [pingDialog, setPingDialog] = useState<{
    ok: boolean
    title: string
    detail: string
  } | null>(null)

  const reload = useCallback(async () => {
    const [s, h, p, c, session] = await Promise.all([
      window.wanmeiAPI.getUserSettings(),
      window.wanmeiAPI.listTaskHistory(),
      window.wanmeiAPI.aiListProviders(),
      window.wanmeiAPI.getConfig(),
      window.wanmeiAPI.getSession()
    ])
    setSettings(s)
    setHistory(h)
    setProviders(p)
    setConfig(c)
    setApiBaseDraft(c.apiBaseUrl || '')
    setSession(session)
    setNickDraft(session.displayName || '')
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  async function save(partial: Partial<UserSettings>): Promise<void> {
    setSaving(true)
    setMessage(null)
    try {
      const next = await window.wanmeiAPI.setUserSettings(partial)
      setSettings(next)
      setMessage({ type: 'ok', text: '设置已保存' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setSaving(false)
    }
  }

  async function pickDefaultDir(): Promise<void> {
    const dir = await window.wanmeiAPI.openDirectoryDialog()
    if (dir) await save({ defaultOutputDir: dir })
  }

  async function clearHistory(): Promise<void> {
    await window.wanmeiAPI.clearTaskHistory()
    setHistory([])
    setMessage({ type: 'ok', text: '任务历史已清空' })
  }

  async function saveKey(id: AiProviderId): Promise<void> {
    const key = keyDrafts[id]?.trim() || ''
    if (!key) {
      setMessage({ type: 'err', text: '请输入 API Key' })
      return
    }
    await window.wanmeiAPI.aiSetApiKey(id, key)
    setKeyDrafts((prev) => ({ ...prev, [id]: '' }))
    const p = await window.wanmeiAPI.aiListProviders()
    setProviders(p)
    setMessage({ type: 'ok', text: 'API Key 已保存（加密存储）' })
  }

  async function clearKey(id: AiProviderId): Promise<void> {
    await window.wanmeiAPI.aiClearApiKey(id)
    const p = await window.wanmeiAPI.aiListProviders()
    setProviders(p)
    setMessage({ type: 'ok', text: '已清除 Key' })
  }

  async function ping(id: AiProviderId): Promise<void> {
    setPingingId(id)
    try {
      // 输入框有新 Key 时先保存再测，避免仍测旧凭证
      const draft = keyDrafts[id]?.trim()
      if (draft) {
        await window.wanmeiAPI.aiSetApiKey(id, draft)
        setKeyDrafts((prev) => ({ ...prev, [id]: '' }))
        const p = await window.wanmeiAPI.aiListProviders()
        setProviders(p)
      }
      const r = await window.wanmeiAPI.aiPing(id)
      const label = providerLabel(id)
      const latency = r.latencyMs != null ? `（${r.latencyMs}ms）` : ''
      setPingDialog({
        ok: r.ok,
        title: r.ok ? `${label} 连通成功` : `${label} 连通失败`,
        detail: `${r.message}${latency}`
      })
    } catch (err) {
      setPingDialog({
        ok: false,
        title: `${providerLabel(id)} 连通失败`,
        detail: err instanceof Error ? err.message : String(err)
      })
    } finally {
      setPingingId(null)
    }
  }

  async function saveApiBase(): Promise<void> {
    const next = await window.wanmeiAPI.setApiBaseUrl(apiBaseDraft.trim())
    setConfig(next)
    setMessage({ type: 'ok', text: 'apiBaseUrl 已更新' })
  }

  async function doLogin(): Promise<void> {
    try {
      const s = await window.wanmeiAPI.login(loginUser.trim(), loginPass)
      setSession(s)
      setNickDraft(s.displayName)
      setMessage({ type: 'ok', text: '登录成功' })
      setLoginPass('')
      const p = await window.wanmeiAPI.aiListProviders()
      setProviders(p)
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  async function doLogout(): Promise<void> {
    const s = await window.wanmeiAPI.logout()
    setSession(s)
    setNickDraft(s.displayName)
    setMessage({ type: 'ok', text: '已退出登录' })
    const p = await window.wanmeiAPI.aiListProviders()
    setProviders(p)
  }

  async function refreshMe(): Promise<void> {
    try {
      const me = await window.wanmeiAPI.getMe()
      setSession((prev) =>
        prev
          ? {
              ...prev,
              displayName: me.displayName,
              avatarUrl: me.avatarUrl,
              balance: me.balance
            }
          : prev
      )
      setNickDraft(me.displayName)
      setMessage({ type: 'ok', text: '资料已刷新' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  async function saveNick(): Promise<void> {
    try {
      const me = await window.wanmeiAPI.updateProfile({ displayName: nickDraft.trim() })
      setSession((prev) =>
        prev ? { ...prev, displayName: me.displayName, balance: me.balance } : prev
      )
      setMessage({ type: 'ok', text: '昵称已更新' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  async function doChangePassword(): Promise<void> {
    try {
      await window.wanmeiAPI.changePassword(oldPass, newPass)
      setOldPass('')
      setNewPass('')
      setMessage({ type: 'ok', text: '密码已修改' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  async function pickAvatar(): Promise<void> {
    try {
      const me = await window.wanmeiAPI.uploadAvatar()
      if (!me) return
      setSession((prev) =>
        prev ? { ...prev, avatarUrl: me.avatarUrl, displayName: me.displayName } : prev
      )
      setMessage({ type: 'ok', text: '头像已更新' })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    }
  }

  function providerLabel(id: AiProviderId): string {
    return providers.find((p) => p.id === id)?.label || id
  }

  function providerStatus(id: AiProviderId): AiProviderStatus | undefined {
    return providers.find((p) => p.id === id)
  }

  return (
    <div>
      <PageHeader
        title="设置"
        description="本地偏好、AI API Key、账号代理与最近任务。Key 加密保存在本机。"
      />

      <section className="panel">
        <h2 className="panel__title">输出与加速</h2>
        <div className="field">
          <label htmlFor="set-outdir">默认输出目录</label>
          <div className="field__row">
            <input
              id="set-outdir"
              type="text"
              value={settings.defaultOutputDir}
              readOnly
              placeholder="未设置：各工具默认输出到源文件旁"
            />
            <button
              type="button"
              className="btn btn--secondary"
              disabled={saving}
              onClick={() => void pickDefaultDir()}
            >
              选择目录
            </button>
            {settings.defaultOutputDir ? (
              <button
                type="button"
                className="btn btn--ghost"
                disabled={saving}
                onClick={() => void save({ defaultOutputDir: '' })}
              >
                清除
              </button>
            ) : null}
          </div>
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.preferGpu}
            disabled={saving}
            onChange={(e) => void save({ preferGpu: e.target.checked })}
          />
          有可用 GPU 时默认勾选硬件加速（压缩 / 改分辨率等）
        </label>
      </section>

      <section className="panel">
        <h2 className="panel__title">AI 凭证</h2>
        <p className="field-hint">
          支持厂商：OpenAI、DeepSeek、通义（DashScope）、SiliconFlow、可灵、火山方舟。申请 Key
          后填入即可；也可用账号代理（需自建后端）。火山方舟请在控制台开通豆包 / Seedream /
          Seedance 后再用对应 Model ID。
        </p>
        <div className="field">
          <label htmlFor="ai-cred-mode">凭证路由</label>
          <select
            id="ai-cred-mode"
            value={settings.aiCredentialMode}
            disabled={saving}
            onChange={(e) =>
              void save({ aiCredentialMode: e.target.value as AiCredentialMode })
            }
          >
            <option value="preferUserKey">优先自备 API Key</option>
            <option value="preferAccount">优先账号代理（需登录 + apiBaseUrl）</option>
          </select>
        </div>

        {KEY_DRAFT_IDS.map((id) => {
          const st = providerStatus(id)
          return (
            <div key={id} className="field" style={{ marginTop: 16 }}>
              <label className="provider-label">
                <ProviderIcon providerId={id} size={20} />
                <span>
                  {providerLabel(id)}
                  {st?.configured ? (
                    <span className="field-hint"> · 已配置 {st.keyHint || ''}</span>
                  ) : (
                    <span className="field-hint"> · 未配置</span>
                  )}
                </span>
              </label>
              <div className="field__row">
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={st?.configured ? '输入新 Key 以覆盖' : '粘贴 API Key'}
                  value={keyDrafts[id] || ''}
                  onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [id]: e.target.value }))}
                />
                <button type="button" className="btn btn--secondary" onClick={() => void saveKey(id)}>
                  保存
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={pingingId !== null}
                  onClick={() => void ping(id)}
                >
                  {pingingId === id ? '测试中…' : '测试连通'}
                </button>
                {st?.configured ? (
                  <button type="button" className="btn btn--ghost" onClick={() => void clearKey(id)}>
                    清除
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
      </section>

      <section className="panel">
        <h2 className="panel__title">账号与代理</h2>
        <p className="field-hint">
          当前：{session?.displayName || '访客'}
          {session?.authenticated && typeof session.balance === 'number'
            ? ` · 余额 ${session.balance} 积分`
            : ''}
          。配置 apiBaseUrl 后可登录；未部署后端时不影响自备 Key。
        </p>
        <div className="field">
          <label htmlFor="api-base">apiBaseUrl</label>
          <div className="field__row">
            <input
              id="api-base"
              type="url"
              value={apiBaseDraft}
              onChange={(e) => setApiBaseDraft(e.target.value)}
              placeholder="http://127.0.0.1:8787"
            />
            <button type="button" className="btn btn--secondary" onClick={() => void saveApiBase()}>
              保存
            </button>
          </div>
          {config.apiBaseUrl ? (
            <p className="field-hint">当前：{config.apiBaseUrl}</p>
          ) : null}
        </div>
        <div className="field__row">
          <input
            type="text"
            placeholder="用户名"
            value={loginUser}
            onChange={(e) => setLoginUser(e.target.value)}
          />
          <input
            type="password"
            placeholder="密码"
            value={loginPass}
            onChange={(e) => setLoginPass(e.target.value)}
          />
          <button type="button" className="btn btn--secondary" onClick={() => void doLogin()}>
            登录
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => void doLogout()}>
            退出
          </button>
        </div>
        {session?.authenticated ? (
          <div style={{ marginTop: 16 }}>
            <div className="field__row" style={{ alignItems: 'center', marginBottom: 8 }}>
              {session.avatarUrl ? (
                <img
                  src={session.avatarUrl}
                  alt=""
                  width={48}
                  height={48}
                  style={{ borderRadius: 8, objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 8,
                    background: 'var(--surface-2, #e2e8f0)'
                  }}
                />
              )}
              <button type="button" className="btn btn--ghost" onClick={() => void pickAvatar()}>
                更换头像
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => void refreshMe()}>
                刷新余额
              </button>
            </div>
            <div className="field__row">
              <input
                type="text"
                placeholder="昵称"
                value={nickDraft}
                onChange={(e) => setNickDraft(e.target.value)}
              />
              <button type="button" className="btn btn--secondary" onClick={() => void saveNick()}>
                保存昵称
              </button>
            </div>
            <div className="field__row" style={{ marginTop: 8 }}>
              <input
                type="password"
                placeholder="原密码"
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
              />
              <input
                type="password"
                placeholder="新密码"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
              />
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => void doChangePassword()}
              >
                修改密码
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {message ? (
        <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
      ) : null}

      <section className="panel">
        <div className="field__row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 className="panel__title" style={{ margin: 0 }}>
            最近任务
          </h2>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!history.length}
            onClick={() => void clearHistory()}
          >
            清空历史
          </button>
        </div>
        {history.length === 0 ? (
          <p className="field-hint">暂无记录。完成批量或 AI 任务后会显示在这里。</p>
        ) : (
          <ul className="file-list ai-history-list" aria-label="任务历史">
            {history.map((h) => {
              const open = expandedHistoryId === h.id
              const inputSummary = summarizeHistoryInput(h.input)
              const mdOut = historyOutputMarkdown(h.output)
              const textOut = historyOutputText(h.output)
              const mediaPaths = historyMediaPaths(h)
              const docPaths = historyTextDocPaths(h)
              const pathOnly = isPathOnlyOutput(h.output)
              const hasTextOut = Boolean(mdOut || textOut || docPaths.length)
              const hasIo = Boolean(h.input || h.output || h.error)
              return (
                <li key={h.id} className="file-list__item ai-history-item">
                  <div className="file-list__main">
                    <div className="file-list__name">
                      <Link to={h.tool}>{h.label}</Link>
                    </div>
                    <div className="file-list__meta">
                      {formatHistoryTime(h.finishedAt)} · 成功 {h.successCount} · 失败 {h.failCount}
                      {h.revealPath ? ` · ${baseName(h.revealPath)}` : ''}
                      {inputSummary ? ` · ${inputSummary}` : ''}
                    </div>
                    {open && hasIo ? (
                      <div className="ai-history-detail">
                        {h.input ? (
                          <div className="ai-history-block">
                            <div className="ai-history-block__title">输入</div>
                            <pre className="ai-history-pre">{JSON.stringify(h.input, null, 2)}</pre>
                          </div>
                        ) : null}
                        {hasTextOut || mediaPaths.length || (h.output && !pathOnly) ? (
                          <div className="ai-history-block">
                            <div className="ai-history-block__title">输出</div>
                            {hasTextOut ? (
                              <HistoryTextOutput
                                markdown={mdOut}
                                text={mdOut ? null : textOut}
                                docPaths={docPaths}
                              />
                            ) : null}
                            {mediaPaths.length ? (
                              <div className="ai-history-media-list">
                                {mediaPaths.map((p) => (
                                  <HistoryMediaPreview key={p} path={p} />
                                ))}
                              </div>
                            ) : null}
                            {!hasTextOut && !mediaPaths.length && h.output && !pathOnly ? (
                              <pre className="ai-history-pre">
                                {JSON.stringify(h.output, null, 2)}
                              </pre>
                            ) : null}
                          </div>
                        ) : null}
                        {h.error ? (
                          <div className="ai-history-block">
                            <div className="ai-history-block__title">错误</div>
                            <pre className="ai-history-pre">{h.error}</pre>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="ai-history-actions">
                    {hasIo ? (
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => setExpandedHistoryId(open ? null : h.id)}
                      >
                        {open ? '收起' : '详情'}
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {pingDialog ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setPingDialog(null)}
        >
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ping-dialog-title"
            aria-describedby="ping-dialog-detail"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="ping-dialog-title" className="modal__title">
              {pingDialog.title}
            </h3>
            <p
              id="ping-dialog-detail"
              className={`modal__body ${pingDialog.ok ? 'modal__body--ok' : 'modal__body--err'}`}
            >
              {pingDialog.detail}
            </p>
            <div className="modal__actions">
              <button type="button" className="btn btn--primary" onClick={() => setPingDialog(null)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
