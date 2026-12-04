import { existsSync, statSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { spawnSync } from 'child_process'
import type { AudioSpeedOptions, AudioSpeedResult } from '../../shared/types'
import { audioFileEncodeArgs, buildAtempoChain, inferAudioFileFormat } from './audio-encode'
import { getFfmpegPath, parseFfmpegTimeProgress, runFfmpeg } from './ffmpeg'
import { probeAudio } from './audio-probe'

let rubberbandAvailable: boolean | null = null

export function hasRubberbandFilter(): boolean {
  if (rubberbandAvailable !== null) return rubberbandAvailable
  try {
    const result = spawnSync(getFfmpegPath(), ['-hide_banner', '-filters'], {
      encoding: 'utf8',
      windowsHide: true
    })
    const out = `${result.stdout || ''}\n${result.stderr || ''}`
    rubberbandAvailable = /\brubberband\b/.test(out)
  } catch {
    rubberbandAvailable = false
  }
  return rubberbandAvailable
}

export function defaultAudioSpeedOutputPath(inputPath: string, outputDir?: string): string {
  const dir = outputDir || dirname(inputPath)
  const name = basename(inputPath, extname(inputPath))
  const ext = extname(inputPath) || '.mp3'
  return join(dir, `${name}_speed${ext}`)
}

export async function changeAudioSpeed(
  options: AudioSpeedOptions,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<AudioSpeedResult> {
  if (!existsSync(options.inputPath)) {
    throw new Error('输入文件不存在')
  }
  const speed = options.speed
  if (!(speed >= 0.25 && speed <= 4)) {
    throw new Error('速度倍率须在 0.25～4 之间')
  }

  const info = await probeAudio(options.inputPath)
  const format = inferAudioFileFormat(options.inputPath) || 'mp3'
  const pitch = options.pitchSemitones ?? 0
  const changePitch = Boolean(options.changePitch) || pitch !== 0
  const outDuration = info.duration / speed
  let usedRubberband = false
  let filter: string

  if (changePitch && hasRubberbandFilter()) {
    usedRubberband = true
    const pitchFactor = Math.pow(2, pitch / 12)
    // tempo = speed, pitch = pitchFactor（相对）
    filter = `rubberband=tempo=${speed}:pitch=${pitchFactor}`
  } else if (changePitch) {
    // 简易：asetrate 改变音高并联动速度，再 aresample；再叠加 atempo 纠正到目标速度
    const pitchFactor = Math.pow(2, pitch / 12)
    const rate = Math.round((info.sampleRate || 44100) * pitchFactor * speed)
    filter = `asetrate=${rate},aresample=${info.sampleRate || 44100}`
  } else {
    // 保持音高的变速
    filter = buildAtempoChain(speed)
  }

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
      const p = parseFfmpegTimeProgress(chunk, outDuration || info.duration)
      if (p !== null) onProgress(Math.min(99, p))
    }
  })

  onProgress(100)
  return {
    outputPath: options.outputPath,
    sizeAfter: statSync(options.outputPath).size,
    usedRubberband
  }
}
