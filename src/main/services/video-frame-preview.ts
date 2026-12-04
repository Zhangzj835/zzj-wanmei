import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { runFfmpeg } from './ffmpeg'
import { probeVideo } from './video-probe'

function formatTs(sec: number): string {
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = s % 60
  const whole = Math.floor(rest)
  const ms = Math.round((rest - whole) * 1000)
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${pad(h)}:${pad(m)}:${pad(whole)}.${pad(ms, 3)}`
}

/** 截取单帧，返回 data URL（jpeg），供截取页预览 */
export async function previewVideoFrame(
  inputPath: string,
  timeSec: number
): Promise<{ dataUrl: string; timeSec: number }> {
  if (!existsSync(inputPath)) {
    throw new Error('输入文件不存在')
  }
  const info = await probeVideo(inputPath)
  const t = Math.min(Math.max(timeSec, 0), Math.max(info.duration - 0.05, 0))
  const tmp = mkdtempSync(join(tmpdir(), 'wanmei-frame-'))
  const out = join(tmp, 'frame.jpg')
  try {
    await runFfmpeg({
      args: [
        '-y',
        '-ss',
        formatTs(t),
        '-i',
        inputPath,
        '-frames:v',
        '1',
        '-q:v',
        '5',
        '-vf',
        'scale=480:-1',
        out
      ]
    })
    const buf = readFileSync(out)
    return {
      dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`,
      timeSec: t
    }
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}
