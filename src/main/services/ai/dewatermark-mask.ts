import { writeFileSync } from 'fs'
import { join } from 'path'
import sharp from 'sharp'
import type { AiDewatermarkMark } from '../../../shared/types'
import { marksToMaskSvg } from '../../../shared/dewatermark-marks'

/** 将标记栅格化为 removelogo / LaMa 用的灰度 PNG（白=水印区） */
export async function writeMaskPng(
  marks: AiDewatermarkMark[],
  mediaWidth: number,
  mediaHeight: number,
  dir: string,
  fileName = 'mask.png'
): Promise<string> {
  const svg = marksToMaskSvg(marks, mediaWidth, mediaHeight)
  const svgPath = join(dir, 'mask.svg')
  writeFileSync(svgPath, svg, 'utf8')
  const outPath = join(dir, fileName)
  await sharp(Buffer.from(svg))
    .resize(Math.round(mediaWidth), Math.round(mediaHeight), { fit: 'fill' })
    .greyscale()
    .png()
    .toFile(outPath)
  return outPath
}

/** FFmpeg filter 路径：在 cwd=dir 时用相对文件名，避免 Windows 盘符冒号 */
export function removelogoFilterRelative(maskFileName = 'mask.png'): string {
  return `removelogo=${maskFileName}`
}
