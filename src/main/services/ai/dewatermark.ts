import { basename, dirname, extname, join } from 'path'
import { existsSync, mkdirSync, rmSync, unlinkSync } from 'fs'
import { app } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import type {
  AiDewatermarkRequest,
  AiDewatermarkResult,
  DewatermarkQualityMode
} from '../../../shared/types'
import {
  buildDelogoFilterFromRegions,
  marksToDelogoRegions,
  normalizeDewatermarkMarks,
  resolveDewatermarkQualityMode
} from '../../../shared/dewatermark-marks'
import { parseFfmpegTimeProgress, runFfmpeg } from '../ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities } from '../gpu'
import { probeVideo } from '../video-probe'
import { probeImage } from '../image-probe'
import { runAiJob } from './ai-job-runner'
import { ensureDir } from './paths'
import { removelogoFilterRelative, writeMaskPng } from './dewatermark-mask'
import { runLamaInpaint } from './lama-inpaint'

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'])

export function defaultDewatermarkOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_dewatermark${ext}`)
}

async function resolveMediaSize(
  inputPath: string,
  isImage: boolean
): Promise<{ width: number; height: number; duration: number }> {
  if (isImage) {
    const info = await probeImage(inputPath)
    return { width: info.width, height: info.height, duration: 0 }
  }
  const info = await probeVideo(inputPath)
  return { width: info.width, height: info.height, duration: info.duration }
}

function unlinkIfExists(path: string): void {
  if (!existsSync(path)) return
  try {
    unlinkSync(path)
  } catch {
    // ignore
  }
}

function tempJobDir(jobId: string): string {
  const dir = join(app.getPath('temp'), 'wanmei-dewatermark', jobId)
  mkdirSync(dir, { recursive: true })
  return dir
}

function cleanupDir(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // ignore
  }
}

async function runDelogoPath(opts: {
  inputPath: string
  outputPath: string
  regions: { x: number; y: number; width: number; height: number }[]
  isImage: boolean
  duration: number
  useGpu?: boolean
  signal?: AbortSignal
  update: (p: { percent: number; message?: string }) => void
}): Promise<{ method: 'delogo'; encoder?: string }> {
  const filter = buildDelogoFilterFromRegions(opts.regions)

  if (opts.isImage) {
    opts.update({ percent: 20, message: '图片去水印（快速）…' })
    await runFfmpeg({
      args: ['-y', '-i', opts.inputPath, '-vf', filter, opts.outputPath],
      signal: opts.signal
    })
    return { method: 'delogo' }
  }

  const caps = await detectGpuCapabilities()
  const wantGpu = Boolean(opts.useGpu && caps.recommendGpu)
  let encoderLabel = ''

  const runEncode = async (useGpu: boolean): Promise<void> => {
    const encode = buildVideoEncodeArgs(useGpu && caps.recommendGpu, caps)
    encoderLabel = encode.encoderLabel
    opts.update({
      percent: 20,
      message: useGpu ? `视频去水印编码中（${encode.encoderLabel}）…` : '视频去水印编码中（CPU）…'
    })

    const onStderr =
      opts.duration > 0
        ? (chunk: string) => {
            const p = parseFfmpegTimeProgress(chunk, opts.duration)
            if (p != null) {
              opts.update({
                percent: Math.round(20 + (p / 100) * 72),
                message: useGpu
                  ? `视频去水印编码中（${encode.encoderLabel}）…`
                  : '视频去水印编码中（CPU）…'
              })
            }
          }
        : undefined

    await runFfmpeg({
      args: [
        '-y',
        ...encode.preInput,
        '-i',
        opts.inputPath,
        '-vf',
        filter,
        ...encode.postInput,
        '-c:a',
        'copy',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        opts.outputPath
      ],
      onStderr,
      signal: opts.signal
    })
  }

  try {
    await runEncode(wantGpu)
  } catch (err) {
    if (opts.signal?.aborted) throw err
    if (!wantGpu) throw err
    unlinkIfExists(opts.outputPath)
    opts.update({ percent: 20, message: 'GPU 编码失败，回退 CPU…' })
    await runEncode(false)
    encoderLabel = `${encoderLabel}（GPU 失败已回退）`
  }

  return { method: 'delogo', encoder: encoderLabel }
}

async function runRemovelogoPath(opts: {
  jobId: string
  inputPath: string
  outputPath: string
  marks: ReturnType<typeof normalizeDewatermarkMarks>
  width: number
  height: number
  isImage: boolean
  duration: number
  useGpu?: boolean
  signal?: AbortSignal
  update: (p: { percent: number; message?: string }) => void
}): Promise<{ method: 'removelogo'; encoder?: string }> {
  const dir = tempJobDir(opts.jobId)
  try {
    opts.update({ percent: 15, message: '生成水印遮罩…' })
    await writeMaskPng(opts.marks, opts.width, opts.height, dir, 'mask.png')
    const filter = removelogoFilterRelative('mask.png')

    if (opts.isImage) {
      opts.update({ percent: 25, message: '图片精细去水印（removelogo）…' })
      await runFfmpeg({
        args: ['-y', '-i', opts.inputPath, '-vf', filter, opts.outputPath],
        cwd: dir,
        signal: opts.signal
      })
      return { method: 'removelogo' }
    }

    const caps = await detectGpuCapabilities()
    const wantGpu = Boolean(opts.useGpu && caps.recommendGpu)
    let encoderLabel = ''

    const runEncode = async (useGpu: boolean): Promise<void> => {
      const encode = buildVideoEncodeArgs(useGpu && caps.recommendGpu, caps)
      encoderLabel = encode.encoderLabel
      opts.update({
        percent: 25,
        message: useGpu
          ? `精细去水印编码中（${encode.encoderLabel}，较慢）…`
          : '精细去水印编码中（CPU，较慢）…'
      })

      const onStderr =
        opts.duration > 0
          ? (chunk: string) => {
              const p = parseFfmpegTimeProgress(chunk, opts.duration)
              if (p != null) {
                opts.update({
                  percent: Math.round(25 + (p / 100) * 68),
                  message: useGpu
                    ? `精细去水印编码中（${encode.encoderLabel}，较慢）…`
                    : '精细去水印编码中（CPU，较慢）…'
                })
              }
            }
          : undefined

      await runFfmpeg({
        args: [
          '-y',
          ...encode.preInput,
          '-i',
          opts.inputPath,
          '-vf',
          filter,
          ...encode.postInput,
          '-c:a',
          'copy',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          opts.outputPath
        ],
        cwd: dir,
        onStderr,
        signal: opts.signal
      })
    }

    try {
      await runEncode(wantGpu)
    } catch (err) {
      if (opts.signal?.aborted) throw err
      if (!wantGpu) throw err
      unlinkIfExists(opts.outputPath)
      opts.update({ percent: 25, message: 'GPU 编码失败，回退 CPU…' })
      await runEncode(false)
      encoderLabel = `${encoderLabel}（GPU 失败已回退）`
    }

    return { method: 'removelogo', encoder: encoderLabel }
  } finally {
    cleanupDir(dir)
  }
}

export async function removeWatermark(
  event: IpcMainInvokeEvent | null,
  req: AiDewatermarkRequest
): Promise<AiDewatermarkResult> {
  return runAiJob({
    event,
    tool: '/ai/dewatermark',
    label: 'AI 去水印',
    providerId: req.providerId,
    input: { ...req },
    work: async ({ jobId, signal, update }) => {
      if (!existsSync(req.inputPath)) {
        throw new Error('输入文件不存在')
      }

      const marks = normalizeDewatermarkMarks(req)
      if (!marks.length) {
        throw new Error('请至少标记一处水印区域')
      }

      ensureDir(dirname(req.outputPath))
      const mode: DewatermarkQualityMode = resolveDewatermarkQualityMode(req)

      const isImage = IMAGE_EXTS.has(extname(req.inputPath).toLowerCase())
      update({ percent: 10, message: '解析水印区域…' })
      const size = await resolveMediaSize(req.inputPath, isImage)
      const regions = marksToDelogoRegions(marks, size.width, size.height)
      if (!regions.length) {
        throw new Error('水印区域无效或超出画面')
      }

      if (mode === 'ai') {
        await runLamaInpaint({
          inputPath: req.inputPath,
          outputPath: req.outputPath,
          marks,
          mediaWidth: size.width,
          mediaHeight: size.height,
          isImage,
          duration: size.duration,
          useGpu: req.useGpu,
          sampleStepSec: req.sampleStepSec,
          signal,
          update
        })
        update({ percent: 95, message: '完成' })
        return {
          outputPath: req.outputPath,
          jobId,
          method: 'ai-inpaint' as const
        }
      }

      if (mode === 'quality') {
        const result = await runRemovelogoPath({
          jobId,
          inputPath: req.inputPath,
          outputPath: req.outputPath,
          marks,
          width: size.width,
          height: size.height,
          isImage,
          duration: size.duration,
          useGpu: req.useGpu,
          signal,
          update
        })
        update({ percent: 95, message: '完成' })
        return {
          outputPath: req.outputPath,
          jobId,
          method: result.method,
          encoder: result.encoder
        }
      }

      const result = await runDelogoPath({
        inputPath: req.inputPath,
        outputPath: req.outputPath,
        regions,
        isImage,
        duration: size.duration,
        useGpu: req.useGpu,
        signal,
        update
      })
      update({ percent: 95, message: '完成' })
      return {
        outputPath: req.outputPath,
        jobId,
        method: result.method,
        encoder: result.encoder
      }
    }
  })
}
