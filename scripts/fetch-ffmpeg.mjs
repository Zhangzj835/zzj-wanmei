/**
 * 将 @ffmpeg-installer / @ffprobe-installer 中的二进制复制到 resources/ffmpeg/<platform-arch>/
 */
import { createRequire } from 'module'
import { copyFileSync, existsSync, mkdirSync, chmodSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { execSync } from 'child_process'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

function platformKey() {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
  if (process.platform === 'win32') return `win32-${arch}`
  if (process.platform === 'darwin') return `darwin-${arch}`
  return `linux-${arch}`
}

const key = platformKey()
const destDir = join(root, 'resources', 'ffmpeg', key)
mkdirSync(destDir, { recursive: true })

const ffmpegBin = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
const ffprobeBin = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'
const destFfmpeg = join(destDir, ffmpegBin)
const destFfprobe = join(destDir, ffprobeBin)

function ensurePackages() {
  try {
    require.resolve('@ffmpeg-installer/ffmpeg')
    require.resolve('@ffprobe-installer/ffprobe')
  } catch {
    console.log('正在安装 @ffmpeg-installer / @ffprobe-installer …')
    execSync(
      'npm install --save-dev --registry=https://registry.npmmirror.com @ffmpeg-installer/ffmpeg@1.1.0 @ffprobe-installer/ffprobe@2.1.2',
      { cwd: root, stdio: 'inherit', shell: true }
    )
  }
}

function main() {
  console.log(`目标目录: ${destDir}`)
  ensurePackages()

  const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')
  const ffprobeInstaller = require('@ffprobe-installer/ffprobe')

  copyFileSync(ffmpegInstaller.path, destFfmpeg)
  copyFileSync(ffprobeInstaller.path, destFfprobe)

  if (process.platform !== 'win32') {
    chmodSync(destFfmpeg, 0o755)
    chmodSync(destFfprobe, 0o755)
  }

  if (!existsSync(destFfmpeg) || !existsSync(destFfprobe)) {
    throw new Error('复制后文件不存在')
  }

  console.log('已安装内置 FFmpeg:')
  console.log(' ', destFfmpeg)
  console.log(' ', destFfprobe)
}

try {
  main()
} catch (err) {
  console.error(err)
  console.error(`\n请手动将 ffmpeg / ffprobe 放到:\n  ${destDir}\n`)
  process.exit(1)
}
