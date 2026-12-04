import { describe, expect, it, vi, beforeEach } from 'vitest'

const addTaskHistory = vi.fn()

vi.mock('../task-history', () => ({
  addTaskHistory: (...args: unknown[]) => addTaskHistory(...args)
}))

import { cancelAiJob, getAiJob, resetAiJobsForTests, runAiJob, sleep } from './ai-job-runner'

describe('ai-job-runner', () => {
  beforeEach(() => {
    resetAiJobsForTests()
    addTaskHistory.mockReset()
  })

  it('marks succeeded and returns output', async () => {
    const result = await runAiJob({
      event: null,
      tool: '/ai/test',
      label: '测试',
      work: async ({ update }) => {
        update({ percent: 50, message: 'halfway' })
        return { outputPath: 'C:/tmp/out.png', ok: true }
      }
    })
    expect(result.outputPath).toBe('C:/tmp/out.png')
    const job = getAiJob(result.jobId)
    expect(job?.status).toBe('succeeded')
    expect(job?.percent).toBe(100)
  })

  it('persists input and output into task history', async () => {
    await runAiJob({
      event: null,
      tool: '/ai/image',
      label: 'AI 图片生成',
      providerId: 'openai',
      input: { prompt: 'a cat', model: 'dall-e-3', providerId: 'openai' },
      work: async () => ({
        outputPath: 'C:/tmp/cat.png',
        outputPaths: ['C:/tmp/cat.png'],
        jobId: 'ignored'
      })
    })

    expect(addTaskHistory).toHaveBeenCalledTimes(1)
    const entry = addTaskHistory.mock.calls[0][0] as {
      input?: Record<string, unknown>
      output?: Record<string, unknown>
      revealPath?: string
      successCount: number
    }
    expect(entry.successCount).toBe(1)
    expect(entry.revealPath).toBe('C:/tmp/cat.png')
    expect(entry.input).toMatchObject({ prompt: 'a cat', model: 'dall-e-3' })
    expect(entry.output).toMatchObject({
      outputPath: 'C:/tmp/cat.png',
      outputPaths: ['C:/tmp/cat.png']
    })

    const job = getAiJob(
      (
        await runAiJob({
          event: null,
          tool: '/ai/x',
          label: 'x',
          input: { topic: 'hello' },
          work: async () => ({ outputPath: 'a', markdown: '# hello' })
        })
      ).jobId
    )
    expect(job?.input).toMatchObject({ topic: 'hello' })
    expect(job?.output).toMatchObject({ markdown: '# hello' })
  })

  it('persists input and error on failure', async () => {
    await expect(
      runAiJob({
        event: null,
        tool: '/ai/script',
        label: '失败',
        input: { topic: '选题' },
        work: async () => {
          throw new Error('厂商 401')
        }
      })
    ).rejects.toThrow('厂商 401')

    expect(addTaskHistory).toHaveBeenCalledTimes(1)
    const entry = addTaskHistory.mock.calls[0][0] as {
      input?: Record<string, unknown>
      error?: string
      failCount: number
    }
    expect(entry.failCount).toBe(1)
    expect(entry.input).toMatchObject({ topic: '选题' })
    expect(entry.error).toBe('厂商 401')
  })

  it('cancels running job', async () => {
    let sawCancel = false
    const promise = runAiJob({
      event: null,
      tool: '/ai/test',
      label: '慢任务',
      work: async ({ jobId, signal }) => {
        setTimeout(() => cancelAiJob(jobId), 20)
        try {
          await sleep(5000, signal)
        } catch {
          sawCancel = true
          throw new Error('任务已取消')
        }
        return { outputPath: 'x' }
      }
    })
    await expect(promise).rejects.toThrow(/取消/)
    expect(sawCancel).toBe(true)
  })

  it('records failed status', async () => {
    await expect(
      runAiJob({
        event: null,
        tool: '/ai/test',
        label: '失败',
        work: async () => {
          throw new Error('厂商 401')
        }
      })
    ).rejects.toThrow('厂商 401')
  })
})
