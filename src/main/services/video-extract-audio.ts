import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioFormat, ExtractAudioOptions, ExtractAudioResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

const EXT: Record<AudioFormat, string> = {
  mp3: '.mp3',
  m4a: '.m4a',
  wav: '.wav'
}

export function defaultExtractAudioOutputPath(
  inputPath: string,
  format: AudioFormat,
  outputDir?: string
): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  return join(dir, `${name}_audio${EXT[format]}`)
}

function audioEncodeArgs(format: AudioFormat, bitrateKbps: number): string[] {
  if (format === 'mp3') {
    return ['-c:a', 'libmp3lame', '-b:a', `${bitrateKbps}k`]
  }
  if (format === 'm4a') {
    return ['-c:a', 'aac', '-b:a', `${bitrateKbps}k`]
  }
  return ['-c:a', 'pcm_s16le']
}

export async function extractAudio(
  options: ExtractAudioOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<ExtractAudioResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  if (!info.hasAudio) {
    throw new Error('该视频没有音轨，无法提取音频')
  }

  const bitrate = options.bitrateKbps ?? 192
  const args = [
    '-y',
    '-i',
    options.inputPath,
    '-vn',
    ...audioEncodeArgs(options.format, bitrate),
    options.outputPath
  ]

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
