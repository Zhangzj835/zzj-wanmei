import { appendFileSync, existsSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { randomUUID } from 'crypto'
import type { CloneOptions, CloneResult } from '../../shared/types'
import { fileMd5 } from './video-resolution'
import { probeVideo } from './video-probe'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'

export function defaultCloneOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp4'
  return join(dir, `${name}_clone${ext}`)
}

function applyPaddingFallback(outputPath: string): void {
  const tag = `\nwanmei-clone-pad:${randomUUID()}\n`
  appendFileSync(outputPath, tag)
}

export async function cloneVideo(
  options: CloneOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<CloneResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }

  const info = await probeVideo(options.inputPath)
  const md5Before = await fileMd5(options.inputPath)
  const stamp = new Date().toISOString()
  const uuid = randomUUID()

  const args = [
    '-y',
    '-i',
    options.inputPath,
    '-map_metadata',
    '-1',
    '-metadata',
    `title=Wanmei Clone ${uuid.slice(0, 8)}`,
    '-metadata',
    `comment=wanmei-clone-${uuid}`,
    '-metadata',
    `creation_time=${stamp}`,
    '-c',
    'copy',
    options.outputPath
  ]

  await runFfmpeg({
    args,
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, info.duration)
      if (p !== null) onProgress(Math.min(95, p))
    }
  })

  let md5After = await fileMd5(options.outputPath)
  if (md5After === md5Before) {
    applyPaddingFallback(options.outputPath)
    md5After = await fileMd5(options.outputPath)
  }

  onProgress(100)

  return {
    outputPath: options.outputPath,
    md5Before,
    md5After
  }
}
