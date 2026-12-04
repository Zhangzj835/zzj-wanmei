import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { RemoveAudioOptions, RemoveAudioResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultRemoveAudioOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_mute${ext}`)
}

export async function removeAudio(
  options: RemoveAudioOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<RemoveAudioResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  const sizeBefore = info.size

  if (!info.hasAudio) {
    throw new Error('该视频没有音轨')
  }

  const args = [
    '-y',
    '-i',
    options.inputPath,
    '-c:v',
    'copy',
    '-an',
    '-map_metadata',
    '0',
    options.outputPath
  ]

  try {
    await runFfmpeg({
      args,
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, info.duration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  } catch (err) {
    if (signal?.aborted) throw err
    // 部分容器 copy 失败时回退为重编码视频
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-c:v',
        'libx264',
        '-crf',
        '18',
        '-preset',
        'fast',
        '-an',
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
    sizeBefore,
    sizeAfter: statSync(options.outputPath).size
  }
}
