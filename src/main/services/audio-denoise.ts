import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { AudioDenoiseOptions, AudioDenoiseResult, AudioDenoiseStrength } from '../../shared/types'
import { audioFileEncodeArgs, inferAudioFileFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioDenoiseOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp3'
  return join(dir, `${name}_denoised${ext}`)
}

function strengthNr(strength: AudioDenoiseStrength): number {
  if (strength === 'low') return 6
  if (strength === 'high') return 20
  return 12
}

export async function denoiseAudio(
  options: AudioDenoiseOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioDenoiseResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeAudio(options.inputPath)
  const format = inferAudioFileFormat(options.inputPath) || 'mp3'
  const nr = strengthNr(options.strength)
  // afftdn：常见静态构建可用；失败时回退 anlmdn
  const filter = `afftdn=nr=${nr}:nf=-25`

  try {
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-vn',
        '-af',
        filter,
        ...audioFileEncodeArgs(format, 192),
        options.outputPath
      ],
      signal,
      onStderr: (chunk) => {
        const p = parseFfmpegTimeProgress(chunk, info.duration)
        if (p !== null) onProgress(Math.min(99, p))
      }
    })
  } catch (err) {
    if (signal?.aborted) throw err
    const s = options.strength === 'high' ? 15 : options.strength === 'low' ? 3 : 8
    await runFfmpeg({
      args: [
        '-y',
        '-i',
        options.inputPath,
        '-vn',
        '-af',
        `anlmdn=s=${s}`,
        ...audioFileEncodeArgs(format, 192),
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
