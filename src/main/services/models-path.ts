import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { app } from 'electron'

/**
 * 软件运行根目录：打包后与可执行文件同级；开发时为项目 cwd。
 * 大模型等资源放这里，便于把整个软件目录装到非 C 盘。
 */
export function getAppInstallDir(): string {
  if (app.isPackaged) {
    return dirname(app.getPath('exe'))
  }
  return process.cwd()
}

/** 本机模型根目录：`<软件目录>/models` */
export function getModelsRootDir(): string {
  const dir = join(getAppInstallDir(), 'models')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}
