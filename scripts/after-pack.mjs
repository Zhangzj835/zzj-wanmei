/**
 * electron-builder afterPack：在 Windows 上把 build/icon.ico 写入 exe。
 * 保留 win.signAndEditExecutable=false（避免 winCodeSign 下载/符号链接问题），
 * 用纯 JS 的 resedit 改 PE 资源，不依赖 GitHub 二进制。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as ResEdit from 'resedit'

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return

  const exeName = `${context.packager.appInfo.productFilename}.exe`
  const exePath = join(context.appOutDir, exeName)
  const iconPath = join(context.packager.projectDir, 'build', 'icon.ico')

  if (!existsSync(exePath)) {
    console.warn(`[afterPack] skip icon: exe not found (${exePath})`)
    return
  }
  if (!existsSync(iconPath)) {
    console.warn(`[afterPack] skip icon: ico not found (${iconPath}). Run npm run icons:generate`)
    return
  }

  const exe = ResEdit.NtExecutable.from(readFileSync(exePath), { ignoreCert: true })
  const res = ResEdit.NtExecutableResource.from(exe)
  const iconFile = ResEdit.Data.IconFile.from(readFileSync(iconPath))
  const iconEntries = iconFile.icons.map((item) => item.data)

  // Electron 默认图标组 ID 通常为 1；若无则新建
  const existing = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)
  const groupId = existing.length > 0 ? existing[0].id : 1
  const lang = existing.length > 0 ? existing[0].lang : 1033

  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, iconEntries)
  res.outputResource(exe)
  writeFileSync(exePath, Buffer.from(exe.generate()))
  console.log(`[afterPack] set icon → ${exeName}`)
}
