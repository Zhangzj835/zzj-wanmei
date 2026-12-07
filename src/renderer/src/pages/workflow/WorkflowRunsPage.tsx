import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import type { WfRunSummary } from '../../../../shared/workflow-types'
import './workflow.css'

const statusLabel: Record<string, string> = {
  idle: '空闲',
  running: '运行中',
  waiting_human: '待人审',
  succeeded: '成功',
  failed: '失败',
  cancelled: '已取消'
}

export function WorkflowRunsPage(): React.JSX.Element {
  const [runs, setRuns] = useState<WfRunSummary[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    void window.wanmeiAPI
      .workflowListRuns(50)
      .then(setRuns)
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div className="wf-page">
      <PageHeader title="工作流运行历史" description="本地保存的运行快照，可回到对应画布继续编辑。" />
      <div className="wf-toolbar">
        <Link className="btn" to="/workflow">
          返回列表
        </Link>
      </div>
      {error ? <p className="wf-toolbar__status wf-toolbar__status--err">{error}</p> : null}
      {runs.length === 0 ? (
        <p className="wf-inspector__empty">暂无运行记录。</p>
      ) : (
        <div className="wf-list">
          {runs.map((r) => (
            <div key={r.id} className="wf-list-item">
              <div>
                <h3 className="wf-list-item__title">{r.graphName}</h3>
                <p className="wf-list-item__meta">
                  {statusLabel[r.status] || r.status} · {r.percent}% ·{' '}
                  {new Date(r.startedAt).toLocaleString()}
                  {r.finishedAt ? ` → ${new Date(r.finishedAt).toLocaleString()}` : ''}
                </p>
              </div>
              <div className="wf-list-actions">
                <Link className="btn" to={`/workflow/${r.graphId}`}>
                  打开画布
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
