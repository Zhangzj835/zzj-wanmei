import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import type { WfGraphSummary, WfTemplateInfo } from '../../../../shared/workflow-types'
import './workflow.css'

export function WorkflowListPage(): React.JSX.Element {
  const navigate = useNavigate()
  const [list, setList] = useState<WfGraphSummary[]>([])
  const [templates, setTemplates] = useState<WfTemplateInfo[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    const [graphs, tpls] = await Promise.all([
      window.wanmeiAPI.workflowList(),
      window.wanmeiAPI.workflowListTemplates()
    ])
    setList(graphs)
    setTemplates(tpls)
  }, [])

  useEffect(() => {
    void reload().catch((e: Error) => setError(e.message))
  }, [reload])

  async function createBlank(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const g = await window.wanmeiAPI.workflowCreateBlank('未命名工作流')
      navigate(`/workflow/${g.id}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function createFromTemplate(id: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const g = await window.wanmeiAPI.workflowCreateFromTemplate(id)
      navigate(`/workflow/${g.id}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string): Promise<void> {
    if (!confirm('确定删除该工作流？')) return
    await window.wanmeiAPI.workflowDelete(id)
    await reload()
  }

  return (
    <div className="wf-page">
      <PageHeader
        title="画布工作流"
        description="用节点编排选题、文案、文生图、图生视频、校验与拼接。本地保存，主进程执行。"
      />

      <div className="wf-toolbar">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void createBlank()}>
          新建空白
        </button>
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void createFromTemplate(t.id)}
            title={t.description}
          >
            从模板：{t.name}
          </button>
        ))}
        <Link className="btn" to="/workflow/runs">
          运行历史
        </Link>
      </div>

      {error ? <p className="wf-toolbar__status wf-toolbar__status--err">{error}</p> : null}

      {list.length === 0 ? (
        <p className="wf-inspector__empty">还没有工作流。可用「短视频一条龙」模板快速开始。</p>
      ) : (
        <div className="wf-list">
          {list.map((item) => (
            <div key={item.id} className="wf-list-item" style={{ display: 'grid' }}>
              <Link to={`/workflow/${item.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <h3 className="wf-list-item__title">{item.name}</h3>
                <p className="wf-list-item__meta">
                  {item.nodeCount} 个节点 · 更新于{' '}
                  {new Date(item.updatedAt).toLocaleString()}
                  {item.description ? ` · ${item.description}` : ''}
                </p>
              </Link>
              <div className="wf-list-actions">
                <Link className="btn" to={`/workflow/${item.id}`}>
                  打开
                </Link>
                <button type="button" className="btn" onClick={() => void remove(item.id)}>
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
