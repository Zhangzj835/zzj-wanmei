/**
 * 从 wanmei-logo.svg 生成应用图标（PNG / ICO）
 * 供 Electron 窗口、任务栏与 electron-builder 安装包使用。
 */
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const svgPath = join(root, 'src/renderer/src/assets/wanmei-logo.svg')
const buildDir = join(root, 'build')
const resourcesDir = join(root, 'resources')

mkdirSync(buildDir, { recursive: true })
mkdirSync(resourcesDir, { recursive: true })

async function raster(size, outPath) {
  await sharp(svgPath)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outPath)
  console.log(`wrote ${outPath} (${size}x${size})`)
}

const png1024 = join(buildDir, 'icon.png')
const png512 = join(resourcesDir, 'icon.png')

await raster(1024, png1024)
await raster(512, png512)

const tmp = mkdtempSync(join(tmpdir(), 'wanmei-icons-'))
try {
  const sizes = [256, 128, 64, 48, 32, 16]
  const paths = []
  for (const size of sizes) {
    const p = join(tmp, `icon-${size}.png`)
    await sharp(svgPath)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(p)
    paths.push(p)
  }
  const icoBuf = await pngToIco(paths)
  const icoPath = join(buildDir, 'icon.ico')
  writeFileSync(icoPath, icoBuf)
  console.log(`wrote ${icoPath}`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log('icons generated')
