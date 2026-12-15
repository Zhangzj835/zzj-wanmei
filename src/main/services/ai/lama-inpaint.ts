import { existsSync, mkdirSync, readdirSync, rmSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import { randomUUID } from 'crypto'
import sharp from 'sharp'
import type { AiDewatermarkMark, AiDewatermarkRegion } from '../../../shared/types'
import { marksToDelogoRegions, unionExpandedRegion } from '../../../shared/dewatermark-marks'
import { parseFfmpegTimeProgress, runFfmpeg } from '../ffmpeg'
import { buildVideoEncodeArgs, detectGpuCapabilities, type GpuCapabilities } from '../gpu'
import { probeVideo } from '../video-probe'
import { writeMaskPng } from './dewatermark-mask'
import {
  LAMA_INPUT_SIZE,
  assertLamaModelReady,
  downloadLamaModel,
  isLamaModelValid
} from './lama-model'
import { getSharedLamaSession } from './lama-session'

export interface LamaInpaintOptions {
  inputPath: string
  outputPath: string
  marks: AiDewatermarkMark[]
  mediaWidth: number
  mediaHeight: number
  isImage: boolean
  duration: number
  useGpu?: boolean
  /** 抽稀预览：每隔 N 秒取一帧；未设或 <=0 则逐帧 */
  sampleStepSec?: number
  signal?: AbortSignal
  update: (p: { percent: number; message?: string }) => void
}

function workRoot(jobKey: string): string {
  const dir = join(app.getPath('temp'), 'wanmei-lama', jobKey)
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

async function ensureModel(
  update: LamaInpaintOptions['update'],
  signal?: AbortSignal
): Promise<void> {
  if (await isLamaModelValid()) {
    await assertLamaModelReady()
    return
  }
  update({ percent: 5, message: '首次使用需下载 LaMa 模型（约 208MB）…' })
  await downloadLamaModel(
    (pct, message) => {
      update({ percent: Math.min(18, Math.round(5 + (pct / 100) * 13)), message })
    },
    signal,
    { force: true }
  )
}

async function inpaintCropWindow(
  cropPath: string,
  maskCropPath: string,
  outCropPath: string,
  cropW: number,
  cropH: number,
  workDir: string,
  signal?: AbortSignal
): Promise<void> {
  const session = getSharedLamaSession()
  await session.start(signal)

  const tag = randomUUID().slice(0, 8)
  const in512 = join(workDir, `in512_${tag}.png`)
  const mask512 = join(workDir, `mask512_${tag}.png`)
  const out512 = join(workDir, `out512_${tag}.png`)

  await sharp(cropPath).resize(LAMA_INPUT_SIZE, LAMA_INPUT_SIZE, { fit: 'fill' }).png().toFile(in512)
  await sharp(maskCropPath)
    .resize(LAMA_INPUT_SIZE, LAMA_INPUT_SIZE, { fit: 'fill' })
    .greyscale()
    .png()
    .toFile(mask512)

  await session.inpaint(in512, mask512, out512, signal)
  await sharp(out512).resize(cropW, cropH, { fit: 'fill' }).png().toFile(outCropPath)
}

function listFrameFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => /^\d+\.png$/i.test(f))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .map((f) => join(dir, f))
}

function baseName(p: string): string {
  return p.split(/[/\\]/).pop()!
}

async function processImage(opts: LamaInpaintOptions, window: AiDewatermarkRegion): Promise<void> {
  const dir = workRoot(randomUUID().slice(0, 10))
  try {
    opts.update({ percent: 20, message: 'LaMa 处理图片…' })
    const fullMask = await writeMaskPng(opts.marks, opts.mediaWidth, opts.mediaHeight, dir)
    const cropPath = join(dir, 'crop.png')
    const maskCrop = join(dir, 'mask-crop.png')
    const outCrop = join(dir, 'out-crop.png')

    await sharp(opts.inputPath)
      .extract({
        left: window.x,
        top: window.y,
        width: window.width,
        height: window.height
      })
      .png()
      .toFile(cropPath)

    await sharp(fullMask)
      .extract({
        left: window.x,
        top: window.y,
        width: window.width,
        height: window.height
      })
      .png()
      .toFile(maskCrop)

    await inpaintCropWindow(
      cropPath,
      maskCrop,
      outCrop,
      window.width,
      window.height,
      dir,
      opts.signal
    )

    opts.update({ percent: 80, message: '合成输出…' })
    await sharp(opts.inputPath)
      .composite([{ input: outCrop, left: window.x, top: window.y }])
      .toFile(opts.outputPath)
  } finally {
    cleanupDir(dir)
  }
}

async function processVideo(opts: LamaInpaintOptions, window: AiDewatermarkRegion): Promise<void> {
  const dir = workRoot(randomUUID().slice(0, 10))
  const fullDir = join(dir, 'full')
  const cropsDir = join(dir, 'crops')
  const outsDir = join(dir, 'outs')
  const composedDir = join(dir, 'composed')
  mkdirSync(fullDir, { recursive: true })
  mkdirSync(cropsDir, { recursive: true })
  mkdirSync(outsDir, { recursive: true })
  mkdirSync(composedDir, { recursive: true })

  try {
    const info = await probeVideo(opts.inputPath)
    const nativeFps = Math.max(1, info.fps || 25)
    const step = opts.sampleStepSec && opts.sampleStepSec > 0 ? opts.sampleStepSec : 0
    const outFps = step > 0 ? 1 / step : nativeFps
    const fpsFilter = step > 0 ? `fps=${outFps}` : `fps=${nativeFps}`

    opts.update({ percent: 20, message: step > 0 ? '抽稀提取帧（预览）…' : '提取视频帧…' })
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        opts.inputPath,
        '-vf',
        fpsFilter,
        '-start_number',
        '1',
        join(fullDir, '%06d.png')
      ],
      signal: opts.signal,
      onStderr:
        opts.duration > 0
          ? (chunk) => {
              const p = parseFfmpegTimeProgress(chunk, opts.duration)
              if (p != null) {
                opts.update({
                  percent: Math.round(20 + (p / 100) * 12),
                  message: '提取视频帧…'
                })
              }
            }
          : undefined
    })

    const fullFrames = listFrameFiles(fullDir)
    if (!fullFrames.length) throw new Error('未能提取到视频帧')

    const fullMask = await writeMaskPng(opts.marks, opts.mediaWidth, opts.mediaHeight, dir)
    const maskCropPath = join(dir, 'mask-crop.png')
    await sharp(fullMask)
      .extract({
        left: window.x,
        top: window.y,
        width: window.width,
        height: window.height
      })
      .png()
      .toFile(maskCropPath)

    for (const frame of fullFrames) {
      const name = baseName(frame)
      await sharp(frame)
        .extract({
          left: window.x,
          top: window.y,
          width: window.width,
          height: window.height
        })
        .png()
        .toFile(join(cropsDir, name))
    }

    const crops = listFrameFiles(cropsDir)
    await getSharedLamaSession().start(opts.signal)

    for (let i = 0; i < crops.length; i++) {
      if (opts.signal?.aborted) throw new Error('任务已取消')
      const crop = crops[i]!
      const name = baseName(crop)
      opts.update({
        percent: Math.round(32 + ((i + 1) / crops.length) * 40),
        message: `LaMa 修复 ${i + 1}/${crops.length}…`
      })
      await inpaintCropWindow(
        crop,
        maskCropPath,
        join(outsDir, name),
        window.width,
        window.height,
        dir,
        opts.signal
      )
    }

    opts.update({ percent: 75, message: '贴回全帧…' })
    for (let i = 0; i < fullFrames.length; i++) {
      const name = baseName(fullFrames[i]!)
      await sharp(fullFrames[i]!)
        .composite([{ input: join(outsDir, name), left: window.x, top: window.y }])
        .png()
        .toFile(join(composedDir, name))
    }

    opts.update({ percent: 85, message: '编码输出…' })
    const caps = await detectGpuCapabilities()
    const wantGpu = Boolean(opts.useGpu && caps.recommendGpu)
    await encodeFrames(
      composedDir,
      outFps,
      opts.inputPath,
      opts.outputPath,
      wantGpu,
      caps,
      opts.duration,
      opts.signal,
      opts.update
    )
  } finally {
    cleanupDir(dir)
  }
}

async function encodeFrames(
  framesDir: string,
  fps: number,
  inputPath: string,
  outputPath: string,
  wantGpu: boolean,
  caps: GpuCapabilities,
  duration: number,
  signal: AbortSignal | undefined,
  update: LamaInpaintOptions['update']
): Promise<void> {
  const run = async (useGpu: boolean): Promise<void> => {
    const encode = buildVideoEncodeArgs(useGpu && caps.recommendGpu, caps)
    update({
      percent: 88,
      message: useGpu ? `编码中（${encode.encoderLabel}）…` : '编码中（CPU）…'
    })
    // 视频帧序列 + 原音轨
    await runFfmpeg({
      args: [
        '-y',
        '-framerate',
        String(fps),
        '-i',
        join(framesDir, '%06d.png'),
        '-i',
        inputPath,
        ...encode.postInput,
        '-map',
        '0:v:0',
        '-map',
        '1:a?',
        '-c:a',
        'copy',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-shortest',
        outputPath
      ],
      signal,
      onStderr:
        duration > 0
          ? (chunk) => {
              const p = parseFfmpegTimeProgress(chunk, duration)
              if (p != null) {
                update({
                  percent: Math.round(88 + (p / 100) * 8),
                  message: useGpu ? `编码中（${encode.encoderLabel}）…` : '编码中（CPU）…'
                })
              }
            }
          : undefined
    })
  }

  try {
    await run(wantGpu)
  } catch (err) {
    if (signal?.aborted) throw err
    if (!wantGpu) throw err
    await run(false)
  }
}

export async function runLamaInpaint(opts: LamaInpaintOptions): Promise<void> {
  await ensureModel(opts.update, opts.signal)

  const regions = marksToDelogoRegions(opts.marks, opts.mediaWidth, opts.mediaHeight)
  const window = unionExpandedRegion(regions, opts.mediaWidth, opts.mediaHeight, 32)
  if (!window) throw new Error('水印区域无效或超出画面')

  if (opts.isImage) {
    await processImage(opts, window)
  } else {
    await processVideo(opts, window)
  }
}
