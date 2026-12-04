import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { baseName } from '../utils/filePaths'
import type { TaskHistoryEntry, UserSettings } from '../../../shared/types'
import '../styles/components.css'

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

export function SettingsPage(): React.JSX.Element {
  const [settings, setSettings] = useState<UserSettings>({
    defaultOutputDir: '',
    preferGpu: true
  })
  const [history, setHistory] = useState<TaskHistoryEntry[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(async () => {
    const [s, h] = await Promise.all([
      window.wanmeiAPI.getUserSettings(),
      window.wanmeiAPI.listTaskHistory()
    ])
    setSettings(s)
    setHistory(h)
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

  return (
    <div>
      <PageHeader
        title="设置"
        description="本地偏好与最近任务。设置保存在本机，无需登录。"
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
          <p className="field-hint">新打开的工具页会预填此目录，仍可在单次任务中改覆盖。</p>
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

        {message ? (
          <div
            className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}
            style={{ marginTop: 12 }}
          >
            {message.text}
          </div>
        ) : null}
      </section>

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
          <p className="field-hint">暂无记录。完成批量任务后会显示在这里。</p>
        ) : (
          <ul className="file-list" aria-label="任务历史">
            {history.map((h) => (
              <li key={h.id} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    <Link to={h.tool}>{h.label}</Link>
                  </div>
                  <div className="file-list__meta">
                    {formatTime(h.finishedAt)} · 成功 {h.successCount} · 失败 {h.failCount}
                    {h.revealPath ? ` · ${baseName(h.revealPath)}` : ''}
                  </div>
                </div>
                {h.revealPath ? (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void window.wanmeiAPI.showItemInFolder(h.revealPath!)}
                  >
                    打开位置
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
