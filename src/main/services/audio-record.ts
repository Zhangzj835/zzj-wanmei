import { existsSync, mkdirSync, writeFileSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { app } from 'electron'
import { randomUUID } from 'crypto'
import type {
  AudioFileFormat,
  AudioRecordSaveOptions,
  AudioRecordSaveResult
} from '../../shared/types'
import { AUDIO_FILE_EXT, audioFileEncodeArgs } from './audio-encode'
import { parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'

export function defaultAudioRecordOutputPath(
  format: AudioFileFormat,
  outputDir?: string
): string {
  const dir = outputDir || app.getPath('music') || app.getPath('documents')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return join(dir, `recording_${stamp}${AUDIO_FILE_EXT[format]}`)
}

export function writeRecordingTemp(
  buffer: ArrayBuffer | Uint8Array | Buffer,
  ext = '.webm'
): string {
  const dir = join(app.getPath('temp'), 'wanmei-recordings')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, `${randomUUID()}${ext.startsWith('.') ? ext : `.${ext}`}`)
  const data = Buffer.isBuffer(buffer)
    ? buffer
    : Buffer.from(buffer instanceof ArrayBuffer ? buffer : buffer.buffer)
  writeFileSync(path, data)
  return path
}

export async function saveRecordingAsAudio(
  options: AudioRecordSaveOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioRecordSaveResult> {
  if (!existsSync(options.tempInputPath)) {
    throw new Error('录音临时文件不存在')
  }

  const bitrate = options.bitrateKbps ?? 192
  await runFfmpeg({
    args: [
      '-y',
      '-i',
      options.tempInputPath,
      '-vn',
      ...audioFileEncodeArgs(options.format, bitrate),
      options.outputPath
    ],
    signal,
    onStderr: (chunk) => {
      const p = parseFfmpegTimeProgress(chunk, 60)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size
  }
}

export function recordingDisplayName(outputPath: string): string {
  return basename(outputPath, extname(outputPath))
}

export function ensureParentDir(filePath: string): void {
  mkdirSync(dirname(filePath), { recursive: true })
}
