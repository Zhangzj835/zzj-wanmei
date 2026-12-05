/** 经主进程 wanmei-media 协议加载本地文件（开发态 http 页面也能播） */
export function toMediaSrc(filePath: string): string {
  return `wanmei-media://local/?path=${encodeURIComponent(filePath)}`
}
