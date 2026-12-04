import { existsSync, mkdtempSync, statSync, writeFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { basename, dirname, extname, join } from 'path'
import type { AudioFileFormat, AudioMergeOptions, AudioMergeResult } from '../../shared/types'
import { AUDIO_FILE_EXT, audioFileEncodeArgs, compressTargetFormat } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

export function defaultAudioMergeOutputPath(inputPaths: string[], outputDir?: string): string {
  const first = inputPaths[0]
  if (!first) throw new Error('至少需要一个音频文件')
  const dir = outputDir || dirname(first)
  return join(dir, `merged_audio${extname(first) || '.mp3'}`)
}

export async function mergeAudio(
  options: AudioMergeOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioMergeResult> {
  if (!options.inputPaths.length) {
    throw new Error('至少需要一个音频文件')
  }
  if (options.inputPaths.length < 2) {
    throw new Error('合并至少需要 2 个音频文件')
  }
  for (const p of options.inputPaths) {
    if (!existsSync(p)) throw new Error(`文件不存在：${p}`)
  }

  const format =
    options.format ||
    compressTargetFormat(options.inputPaths[0])
  const bitrate = options.bitrateKbps ?? 192

  let totalDuration = 0
  for (const p of options.inputPaths) {
    const info = await probeAudio(p)
    totalDuration += info.duration
  }

  const tmp = mkdtempSync(join(tmpdir(), 'wanmei-audio-merge-'))
  const listFile = join(tmp, 'concat.txt')
  const listBody = options.inputPaths
    .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
    .join('\n')
  writeFileSync(listFile, listBody, 'utf8')

  try {
    // 先尝试 demuxer copy（同编码才稳）
    try {
      await runFfmpeg({
        args: [
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          listFile,
          '-c',
          'copy',
          options.outputPath
        ],
        signal,
        onStderr: (chunk) => {
          const p = parseFfmpegTimeProgress(chunk, totalDuration)
          if (p !== null) onProgress(Math.min(99, p))
        }
      })
    } catch (err) {
      if (signal?.aborted) throw err
      // 统一重编码拼接
      const filterInputs = options.inputPaths.map((_, i) => `[${i}:a]`).join('')
      const filter = `${filterInputs}concat=n=${options.inputPaths.length}:v=0:a=1[aout]`
      const args = ['-y']
      for (const p of options.inputPaths) {
        args.push('-i', p)
      }
      args.push(
        '-filter_complex',
        filter,
        '-map',
        '[aout]',
        ...audioFileEncodeArgs(format, bitrate),
        options.outputPath
      )
      await runFfmpeg({
        args,
        signal,
        onStderr: (chunk) => {
          const p = parseFfmpegTimeProgress(chunk, totalDuration)
          if (p !== null) onProgress(Math.min(99, p))
        }
      })
    }
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }

  onProgress(100)
  const outInfo = await probeAudio(options.outputPath).catch(() => null)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    duration: outInfo?.duration ?? totalDuration
  }
}

export function defaultAudioMergePathWithFormat(
  inputPaths: string[],
  format: AudioFileFormat,
  outputDir?: string
): string {
  const first = inputPaths[0]
  if (!first) throw new Error('至少需要一个音频文件')
  const dir = outputDir || dirname(first)
  return join(dir, `merged_audio${AUDIO_FILE_EXT[format]}`)
}

export function suggestMergeName(_paths: string[]): string {
  return basename(defaultAudioMergeOutputPath(_paths))
}
