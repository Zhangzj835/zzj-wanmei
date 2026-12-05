import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiJob } from '../../../../shared/types'

function isActiveStatus(status: AiJob['status']): boolean {
  return status === 'queued' || status === 'running'
}

function isTrackableJob(job: AiJob, tool: string): boolean {
  if (job.tool !== tool) return false
  // 音色试听不占用正式生成会话
  if (job.input?.preview === true) return false
  return true
}

/**
 * 跟踪某一 AI 工具的后台任务：切页不取消；再进入时从主进程 jobs 接回进度。
 */
export function useAiJobSession(
  tool: string,
  options: {
    applyInput?: (input: Record<string, unknown>) => void
    onSucceeded?: (job: AiJob) => void
    onFailed?: (job: AiJob) => void
    /** 从后台接回任务时的提示（进行中 / 刚完成） */
    onResumed?: (job: AiJob) => void
  } = {}
): {
  busy: boolean
  percent: number
  statusMsg: string
  jobId: string | null
  historyKey: number
  bumpHistory: () => void
  /** 发起新任务前调用：进入 busy，清空上一结果由页面自行处理 */
  beginJob: () => void
  cancelJob: () => Promise<void>
  /**
   * 包装 invoke：进度与终态由 ai:jobProgress 驱动；
   * 仅在任务尚未建立就失败时回落错误文案。
   */
  runTracked: <T>(invoke: () => Promise<T>) => Promise<void>
} {
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(0)
  const [statusMsg, setStatusMsg] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  const activeJobIdRef = useRef<string | null>(null)
  const settledRef = useRef(true)
  const appliedInputForRef = useRef<string | null>(null)
  const optionsRef = useRef(options)
  optionsRef.current = options

  const bumpHistory = useCallback(() => {
    setHistoryKey((k) => k + 1)
  }, [])

  const handleJob = useCallback(
    (job: AiJob, { restoreInput }: { restoreInput?: boolean } = {}) => {
      if (!isTrackableJob(job, tool)) return

      setJobId(job.id)
      setPercent(job.percent)
      setStatusMsg(job.message || job.error || '')

      if (restoreInput && job.input && appliedInputForRef.current !== job.id) {
        optionsRef.current.applyInput?.(job.input)
        appliedInputForRef.current = job.id
        optionsRef.current.onResumed?.(job)
      }

      if (isActiveStatus(job.status)) {
        settledRef.current = false
        activeJobIdRef.current = job.id
        setBusy(true)
        return
      }

      // 终态：仅处理当前跟踪的任务（或尚未绑定 id 时的最新终态）
      if (activeJobIdRef.current && activeJobIdRef.current !== job.id) return

      settledRef.current = true
      activeJobIdRef.current = null
      setBusy(false)

      if (job.status === 'succeeded') {
        setPercent(100)
        try {
          sessionStorage.setItem(`wanmei-ai-seen-${job.id}`, '1')
        } catch {
          /* ignore quota / private mode */
        }
        optionsRef.current.onSucceeded?.(job)
        bumpHistory()
        return
      }
      if (job.status === 'failed' || job.status === 'cancelled') {
        optionsRef.current.onFailed?.(job)
        bumpHistory()
      }
    },
    [tool, bumpHistory]
  )

  // 进入页面：接回进行中的任务；无活跃任务则刷新历史（可能在他页已完成）
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const jobs = await window.wanmeiAPI.aiListJobs()
        if (cancelled) return
        const active = jobs.find((j) => isTrackableJob(j, tool) && isActiveStatus(j.status))
        if (active) {
          handleJob(active, { restoreInput: true })
          return
        }
        // 离开期间完成的任务：刷新历史列表，用户可在历史中打开
        const recentDone = jobs.find(
          (j) =>
            isTrackableJob(j, tool) &&
            j.status === 'succeeded' &&
            typeof j.finishedAt === 'number' &&
            Date.now() - j.finishedAt < 15 * 60 * 1000
        )
        if (recentDone) {
          const seenKey = `wanmei-ai-seen-${recentDone.id}`
          if (!sessionStorage.getItem(seenKey)) {
            sessionStorage.setItem(seenKey, '1')
            handleJob(recentDone, { restoreInput: true })
            return
          }
        }
        bumpHistory()
      } catch {
        /* 忽略列表失败，页面仍可新建任务 */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [tool, handleJob, bumpHistory])

  // 全程监听进度（切走再回来后重新挂上）
  useEffect(() => {
    return window.wanmeiAPI.onAiJobProgress((job) => {
      if (!isTrackableJob(job, tool)) return
      if (activeJobIdRef.current && job.id !== activeJobIdRef.current) {
        // 同工具新任务：仅在活跃态时切换跟踪
        if (!isActiveStatus(job.status)) return
      }
      handleJob(job, { restoreInput: false })
    })
  }, [tool, handleJob])

  const beginJob = useCallback(() => {
    settledRef.current = false
    activeJobIdRef.current = null
    appliedInputForRef.current = null
    setJobId(null)
    setBusy(true)
    setPercent(0)
    setStatusMsg('开始处理')
  }, [])

  const cancelJob = useCallback(async () => {
    const id = activeJobIdRef.current || jobId
    if (!id) return
    await window.wanmeiAPI.aiCancelJob(id)
  }, [jobId])

  const runTracked = useCallback(
    async <T,>(invoke: () => Promise<T>): Promise<void> => {
      beginJob()
      try {
        await invoke()
        // 终态一般已由 progress 处理；若主进程未发事件则兜底结束 busy
        if (!settledRef.current) {
          settledRef.current = true
          setBusy(false)
          bumpHistory()
        }
      } catch (err) {
        if (!settledRef.current) {
          settledRef.current = true
          activeJobIdRef.current = null
          setBusy(false)
          optionsRef.current.onFailed?.({
            id: jobId || '',
            tool,
            label: '',
            status: 'failed',
            percent: 0,
            startedAt: Date.now(),
            error: err instanceof Error ? err.message : String(err),
            message: err instanceof Error ? err.message : String(err)
          })
          bumpHistory()
        }
      }
    },
    [beginJob, bumpHistory, jobId, tool]
  )

  return {
    busy,
    percent,
    statusMsg,
    jobId,
    historyKey,
    bumpHistory,
    beginJob,
    cancelJob,
    runTracked
  }
}
