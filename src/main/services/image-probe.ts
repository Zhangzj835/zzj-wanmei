import { existsSync, statSync } from 'fs'
import sharp from 'sharp'
import type { ImageInfo } from '../../shared/types'

export async function probeImage(inputPath: string): Promise<ImageInfo> {
  if (!existsSync(inputPath)) {
    throw new Error('输入文件不存在')
  }

  try {
    const meta = await sharp(inputPath).metadata()
    if (!meta.width || !meta.height) {
      throw new Error('无法读取图片尺寸')
    }

    return {
      path: inputPath,
      width: meta.width,
      height: meta.height,
      format: meta.format || 'unknown',
      size: statSync(inputPath).size,
      hasOrientation: Boolean(meta.orientation && meta.orientation !== 1)
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/heif|heic/i.test(msg)) {
      throw new Error('当前环境不支持该 HEIC/HEIF 文件')
    }
    throw new Error(`无法读取图片：${msg}`)
  }
}
