/**
 * 将 raw sRGB（3 通道）写成 24-bit BMP Buffer（sharp 不支持直接输出 bmp）。
 */
export function encodeBmp24(width: number, height: number, rgb: Buffer): Buffer {
  const rowStride = Math.floor((width * 3 + 3) / 4) * 4
  const pixelSize = rowStride * height
  const fileSize = 54 + pixelSize
  const buf = Buffer.alloc(fileSize)

  // BITMAPFILEHEADER
  buf.write('BM', 0, 'ascii')
  buf.writeUInt32LE(fileSize, 2)
  buf.writeUInt32LE(0, 6)
  buf.writeUInt32LE(54, 10)

  // BITMAPINFOHEADER
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(width, 18)
  buf.writeInt32LE(height, 22) // bottom-up
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(0, 30)
  buf.writeUInt32LE(pixelSize, 34)
  buf.writeInt32LE(2835, 38)
  buf.writeInt32LE(2835, 42)
  buf.writeUInt32LE(0, 46)
  buf.writeUInt32LE(0, 50)

  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y
    const destRow = 54 + y * rowStride
    for (let x = 0; x < width; x++) {
      const si = (srcY * width + x) * 3
      const di = destRow + x * 3
      buf[di] = rgb[si + 2] // B
      buf[di + 1] = rgb[si + 1] // G
      buf[di + 2] = rgb[si] // R
    }
  }

  return buf
}
