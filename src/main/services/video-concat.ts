import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, dirname, extname, join } from 'path'
import type { VideoConcatOptions, VideoConcatResult } from '../../shared/types'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

export function defaultVideoConcatOutputPath(inputPaths: string[], outputDir?: string): string {
  const first = inputPaths[0]
  if (!first) throw new Error('至少需要一个视频文件')
  const dir = outputDir || dirname(first)
  const ext = extname(first) || '.mp4'
  return join(dir, `merged_video${ext}`)
}

export async function concatVideos(
  options: VideoConcatOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoConcatResult> {
  if (options.inputPaths.length < 2) {
    throw new Error('拼接至少需要 2 个视频文件')
  }
  for (const p of options.inputPaths) {
    if (!existsSync(p)) throw new Error(`文件不存在：${p}`)
  }

  let totalDuration = 0
  for (const p of options.inputPaths) {
    const info = await probeVideo(p)
    totalDuration += info.duration
  }

  const tmp = mkdtempSync(join(tmpdir(), 'wanmei-video-concat-'))
  const listFile = join(tmp, 'concat.txt')
  const listBody = options.inputPaths
    .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
    .join('\n')
  writeFileSync(listFile, listBody, 'utf8')

  try {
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
      const n = options.inputPaths.length
      // 统一缩放到 1280×720 再 concat
      const scaleParts = options.inputPaths
        .map((_, i) => {
          return `[${i}:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`
        })
        .join(';')
      const hasAudioChecks = await Promise.all(
        options.inputPaths.map(async (p) => (await probeVideo(p)).hasAudio)
      )
      const allHaveAudio = hasAudioChecks.every(Boolean)

      if (allHaveAudio) {
        const aParts = options.inputPaths
          .map((_, i) => `[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${i}]`)
          .join(';')
        const concatIn = options.inputPaths.map((_, i) => `[v${i}][a${i}]`).join('')
        const filter = `${scaleParts};${aParts};${concatIn}concat=n=${n}:v=1:a=1[vout][aout]`
        const args = ['-y']
        for (const p of options.inputPaths) args.push('-i', p)
        args.push(
          '-filter_complex',
          filter,
          '-map',
          '[vout]',
          '-map',
          '[aout]',
          '-c:v',
          'libx264',
          '-crf',
          '18',
          '-preset',
          'fast',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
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
      } else {
        const concatIn = options.inputPaths.map((_, i) => `[v${i}]`).join('')
        const filter = `${scaleParts};${concatIn}concat=n=${n}:v=1:a=0[vout]`
        const args = ['-y']
        for (const p of options.inputPaths) args.push('-i', p)
        args.push(
          '-filter_complex',
          filter,
          '-map',
          '[vout]',
          '-an',
          '-c:v',
          'libx264',
          '-crf',
          '18',
          '-preset',
          'fast',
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
    }
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }

  onProgress(100)
  const outInfo = await probeVideo(options.outputPath).catch(() => null)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    duration: outInfo?.duration ?? totalDuration
  }
}

export function suggestConcatName(paths: string[]): string {
  return basename(defaultVideoConcatOutputPath(paths))
}
