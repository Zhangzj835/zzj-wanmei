import { execFile } from 'child_process'
import { promisify } from 'util'
import { getFfmpegPath, assertFfmpegAvailable } from './ffmpeg'

const execFileAsync = promisify(execFile)

export type HwEncoder = 'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'h264_videotoolbox'

export interface GpuCapabilities {
  hasGpu: boolean
  gpuNames: string[]
  ffmpegSupportsHw: boolean
  preferredEncoder: HwEncoder | null
  preferredHwaccel: string | null
  /** 有 GPU 且 FFmpeg 可用对应编码器时为 true */
  recommendGpu: boolean
  summary: string
}

let cached: GpuCapabilities | null = null

async function listSystemGpus(): Promise<string[]> {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name"
        ],
        { windowsHide: true, timeout: 8000 }
      )
      return stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    }

    if (process.platform === 'darwin') {
      const { stdout } = await execFileAsync('system_profiler', ['SPDisplaysDataType'], {
        timeout: 8000
      })
      const names: string[] = []
      for (const line of stdout.split(/\r?\n/)) {
        const m = /^\s*Chipset Model:\s*(.+)\s*$/.exec(line)
        if (m) names.push(m[1].trim())
      }
      return names
    }
  } catch {
    // ignore
  }
  return []
}

function runFfmpegText(args: string[]): Promise<string> {
  assertFfmpegAvailable()
  return new Promise((resolve, reject) => {
    execFile(
      getFfmpegPath(),
      args,
      { windowsHide: true, timeout: 15000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        // ffmpeg -encoders 等信息常写到 stderr
        const text = `${stdout || ''}\n${stderr || ''}`
        if (err && !text.trim()) reject(err)
        else resolve(text)
      }
    )
  })
}

function pickEncoder(
  encoderText: string,
  gpuNames: string[]
): { encoder: HwEncoder | null; hwaccel: string | null } {
  const has = (name: string): boolean => encoderText.includes(name)
  const joined = gpuNames.join(' ').toLowerCase()

  const candidates: Array<{ encoder: HwEncoder; hwaccel: string; match: boolean }> = [
    {
      encoder: 'h264_nvenc',
      hwaccel: 'cuda',
      match: /nvidia|geforce|quadro|rtx|gtx/.test(joined)
    },
    {
      encoder: 'h264_amf',
      hwaccel: 'd3d11va',
      match: /amd|radeon|rx\s|vega/.test(joined)
    },
    {
      encoder: 'h264_qsv',
      hwaccel: 'qsv',
      match: /intel|uhd|iris|arc/.test(joined)
    },
    {
      encoder: 'h264_videotoolbox',
      hwaccel: 'videotoolbox',
      match: process.platform === 'darwin'
    }
  ]

  // 优先匹配本机 GPU 厂商对应的编码器
  for (const c of candidates) {
    if (c.match && has(c.encoder)) {
      return { encoder: c.encoder, hwaccel: c.hwaccel }
    }
  }

  // 退而求其次：任意可用硬件编码器
  const order: Array<{ encoder: HwEncoder; hwaccel: string }> = [
    { encoder: 'h264_nvenc', hwaccel: 'cuda' },
    { encoder: 'h264_videotoolbox', hwaccel: 'videotoolbox' },
    { encoder: 'h264_amf', hwaccel: 'd3d11va' },
    { encoder: 'h264_qsv', hwaccel: 'qsv' }
  ]
  for (const c of order) {
    if (has(c.encoder)) return c
  }

  return { encoder: null, hwaccel: null }
}

export async function detectGpuCapabilities(force = false): Promise<GpuCapabilities> {
  if (cached && !force) return cached

  const gpuNames = await listSystemGpus()
  const hasGpu = gpuNames.some((n) => !/microsoft basic render|remote display/i.test(n))

  let encoderText = ''
  try {
    encoderText = await runFfmpegText(['-hide_banner', '-encoders'])
  } catch {
    encoderText = ''
  }

  const { encoder, hwaccel } = pickEncoder(encoderText, hasGpu ? gpuNames : [])
  const ffmpegSupportsHw = Boolean(encoder)
  const recommendGpu = hasGpu && ffmpegSupportsHw

  let summary: string
  if (recommendGpu) {
    summary = `已检测到 GPU（${gpuNames[0] || '未知'}），将默认使用 ${encoder}`
  } else if (hasGpu && !ffmpegSupportsHw) {
    summary = `已检测到 GPU（${gpuNames[0] || '未知'}），但当前 FFmpeg 无可用硬件编码器，将使用 CPU`
  } else {
    summary = '未检测到可用 GPU，将使用 CPU 编码'
  }

  cached = {
    hasGpu,
    gpuNames: hasGpu ? gpuNames : [],
    ffmpegSupportsHw,
    preferredEncoder: encoder,
    preferredHwaccel: hwaccel,
    recommendGpu,
    summary
  }
  return cached
}

export interface EncodeArgOptions {
  /** 目标视频码率（kbps）；设定后走码率模式，用于体积控制 */
  videoBitrateKbps?: number
  /** CRF/CQ 质量，默认 23 */
  quality?: number
}

/** 生成视频编码参数（不含输入输出路径） */
export function buildVideoEncodeArgs(
  useGpu: boolean,
  caps: GpuCapabilities,
  options: EncodeArgOptions = {}
): { preInput: string[]; postInput: string[]; encoderLabel: string } {
  const quality = options.quality ?? 23
  const br = options.videoBitrateKbps
  const brStr = br ? `${Math.max(80, Math.round(br))}k` : null

  if (useGpu && caps.preferredEncoder) {
    const preInput: string[] = []
    if (caps.preferredHwaccel) {
      preInput.push('-hwaccel', caps.preferredHwaccel)
    }

    switch (caps.preferredEncoder) {
      case 'h264_nvenc':
        return {
          preInput,
          postInput: brStr
            ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-b:v', brStr, '-maxrate', brStr, '-bufsize', `${Math.round(Number(br) * 2)}k`]
            : ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', String(quality), '-b:v', '0'],
          encoderLabel: brStr ? `h264_nvenc ${brStr}` : 'h264_nvenc (GPU)'
        }
      case 'h264_qsv':
        return {
          preInput,
          postInput: brStr
            ? ['-c:v', 'h264_qsv', '-b:v', brStr, '-maxrate', brStr]
            : ['-c:v', 'h264_qsv', '-global_quality', String(quality)],
          encoderLabel: brStr ? `h264_qsv ${brStr}` : 'h264_qsv (GPU)'
        }
      case 'h264_amf':
        return {
          preInput,
          postInput: brStr
            ? ['-c:v', 'h264_amf', '-quality', 'balanced', '-rc', 'vbr_latency', '-b:v', brStr]
            : ['-c:v', 'h264_amf', '-quality', 'balanced', '-rc', 'cqp', '-qp_i', String(quality), '-qp_p', String(quality)],
          encoderLabel: brStr ? `h264_amf ${brStr}` : 'h264_amf (GPU)'
        }
      case 'h264_videotoolbox':
        return {
          preInput,
          postInput: ['-c:v', 'h264_videotoolbox', '-b:v', brStr || '5M', '-allow_sw', '1'],
          encoderLabel: brStr ? `h264_videotoolbox ${brStr}` : 'h264_videotoolbox (GPU)'
        }
    }
  }

  return {
    preInput: [],
    postInput: brStr
      ? ['-c:v', 'libx264', '-b:v', brStr, '-maxrate', brStr, '-bufsize', `${Math.round(Number(br) * 2)}k`, '-preset', 'medium']
      : ['-c:v', 'libx264', '-crf', String(quality), '-preset', 'medium'],
    encoderLabel: brStr ? `libx264 ${brStr}` : `libx264 crf${quality}`
  }
}
