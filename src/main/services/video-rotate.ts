import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { VideoRotateOptions, VideoRotateResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultVideoRotateOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_rotated${ext}`)
}

function buildVf(options: VideoRotateOptions): string | null {
  const parts: string[] = []
  if (options.angle === 90) parts.push('transpose=1')
  else if (options.angle === 270) parts.push('transpose=2')
  else if (options.angle === 180) parts.push('transpose=1,transpose=1')
  if (options.flipHorizontal) parts.push('hflip')
  if (options.flipVertical) parts.push('vflip')
  return parts.length ? parts.join(',') : null
}

export async function rotateVideo(
  options: VideoRotateOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoRotateResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const vf = buildVf(options)
  const fixOnly = Boolean(options.fixOrientation) && !vf
  if (!vf && !options.fixOrientation) {
    throw new Error('请选择旋转角度、翻转，或勾选按元数据摆正')
  }

  const info = await probeVideo(options.inputPath)
  const args = ['-y', '-i', options.inputPath]
  if (vf) {
    args.push('-vf', vf)
  }
  // 重编码以应用滤镜 / 摆正；清除旋转元数据
  args.push(
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-preset',
    'fast',
    '-c:a',
    'copy',
    '-metadata:s:v:0',
    'rotate=0',
    options.outputPath
  )

  // fixOnly：无滤镜时仍重编码，让 ffmpeg 应用 displaymatrix 并清除标签
  void fixOnly

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}
