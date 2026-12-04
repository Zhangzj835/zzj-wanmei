import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { VideoWatermarkOptions, VideoWatermarkResult, WatermarkPosition } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultVideoWatermarkOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_watermark${ext}`)
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
}

function overlayXy(position: WatermarkPosition, margin: number): { x: string; y: string } {
  const m = Math.max(0, margin)
  const xMap: Record<WatermarkPosition, string> = {
    tl: `${m}`,
    tc: `(w-overlay_w)/2`,
    tr: `w-overlay_w-${m}`,
    ml: `${m}`,
    mc: `(w-overlay_w)/2`,
    mr: `w-overlay_w-${m}`,
    bl: `${m}`,
    bc: `(w-overlay_w)/2`,
    br: `w-overlay_w-${m}`
  }
  const yMap: Record<WatermarkPosition, string> = {
    tl: `${m}`,
    tc: `${m}`,
    tr: `${m}`,
    ml: `(h-overlay_h)/2`,
    mc: `(h-overlay_h)/2`,
    mr: `(h-overlay_h)/2`,
    bl: `h-overlay_h-${m}`,
    bc: `h-overlay_h-${m}`,
    br: `h-overlay_h-${m}`
  }
  return { x: xMap[position], y: yMap[position] }
}

function drawtextXy(position: WatermarkPosition, margin: number): { x: string; y: string } {
  const m = Math.max(0, margin)
  const xMap: Record<WatermarkPosition, string> = {
    tl: `${m}`,
    tc: `(w-text_w)/2`,
    tr: `w-text_w-${m}`,
    ml: `${m}`,
    mc: `(w-text_w)/2`,
    mr: `w-text_w-${m}`,
    bl: `${m}`,
    bc: `(w-text_w)/2`,
    br: `w-text_w-${m}`
  }
  const yMap: Record<WatermarkPosition, string> = {
    tl: `${m}`,
    tc: `${m}`,
    tr: `${m}`,
    ml: `(h-text_h)/2`,
    mc: `(h-text_h)/2`,
    mr: `(h-text_h)/2`,
    bl: `h-text_h-${m}`,
    bc: `h-text_h-${m}`,
    br: `h-text_h-${m}`
  }
  return { x: xMap[position], y: yMap[position] }
}

function defaultFontFile(): string | null {
  if (process.platform === 'win32') {
    const candidates = [
      'C:/Windows/Fonts/msyh.ttc',
      'C:/Windows/Fonts/msyh.ttf',
      'C:/Windows/Fonts/simhei.ttf',
      'C:/Windows/Fonts/arial.ttf'
    ]
    for (const f of candidates) {
      if (existsSync(f)) return f
    }
    return null
  }
  if (process.platform === 'darwin') {
    const candidates = [
      '/System/Library/Fonts/PingFang.ttc',
      '/System/Library/Fonts/STHeiti Light.ttc',
      '/Library/Fonts/Arial Unicode.ttf',
      '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'
    ]
    for (const f of candidates) {
      if (existsSync(f)) return f
    }
    return null
  }
  return null
}

function colorToFfmpeg(color: string, opacity: number): string {
  const hex = color.replace('#', '').trim()
  let r = 255
  let g = 255
  let b = 255
  if (hex.length === 6) {
    r = parseInt(hex.slice(0, 2), 16)
    g = parseInt(hex.slice(2, 4), 16)
    b = parseInt(hex.slice(4, 6), 16)
  }
  const a = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
  const pad = (n: number): string => n.toString(16).padStart(2, '0')
  return `0x${pad(r)}${pad(g)}${pad(b)}${pad(a)}`
}

export async function watermarkVideo(
  options: VideoWatermarkOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoWatermarkResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  const margin = options.margin ?? 16
  const opacity = Math.max(0, Math.min(1, options.opacity))

  if (options.kind === 'text') {
    const text = options.text?.trim()
    if (!text) throw new Error('请输入水印文字')
    const fontSize = options.fontSize ?? 36
    const color = options.color || '#FFFFFF'
    const font = defaultFontFile()
    const { x, y } = drawtextXy(options.position, margin)
    const fontPart = font ? `:fontfile=${font.replace(/\\/g, '/').replace(/:/g, '\\:')}` : ''
    const vf = `drawtext=text='${escapeDrawtext(text)}'${fontPart}:fontsize=${fontSize}:fontcolor=${colorToFfmpeg(color, opacity)}:x=${x}:y=${y}`

    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-vf',
        vf,
        '-c:v',
        'libx264',
        '-crf',
        '18',
        '-preset',
        'fast',
        '-c:a',
        'copy',
        options.outputPath
      ],
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, info.duration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  } else {
    const imagePath = options.imagePath
    if (!imagePath || !existsSync(imagePath)) {
      throw new Error('请选择 Logo / 贴图文件')
    }
    const scalePercent = Math.max(5, Math.min(80, options.scalePercent ?? 20))
    const { x, y } = overlayXy(options.position, margin)
    const filter = `[1:v]scale=iw*${scalePercent}/100:-1,format=rgba,colorchannelmixer=aa=${opacity}[wm];[0:v][wm]overlay=x=${x}:y=${y}`

    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-i',
        imagePath,
        '-filter_complex',
        filter,
        '-c:v',
        'libx264',
        '-crf',
        '18',
        '-preset',
        'fast',
        '-c:a',
        'copy',
        options.outputPath
      ],
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, info.duration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  }

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
