# 万媒

本地多媒体处理 PC 客户端（Electron + React）。

**视频**：改分辨率、压缩、克隆（改 MD5）、提取音频 / 去音轨、截取片段、格式转换、截取封面。

**图片**：格式转换（含 ICO）、压缩、旋转/翻转、改尺寸、裁剪、文字/Logo 水印、清 EXIF、拼图、抠图。

**音频**：格式转换、压缩、截取、合并、音量/响度、变速变调、均衡器、替换视频音轨、多轨混音、降噪、专辑封面、录音。

联网登录已预留 Auth 接口（当前为本地访客模式）。

## 下载安装包

前往 GitHub Releases 直接下载已打包安装包（Windows / macOS）：

**https://github.com/Zhangzj835/zzj-wanmei/releases**

| 平台 | 文件 |
|------|------|
| Windows | `wanmei-x.x.x-win-x64.exe`（NSIS 安装向导，可自选目录） |
| macOS | `wanmei-x.x.x-mac-arm64.dmg`（或对应 arch） |

推送 `v*` 标签后，GitHub Actions 会自动构建并上传上述安装包。

## 环境要求

- Node.js 18+
- Windows 或 macOS

## 快速开始

```bash
npm install
npm run ffmpeg:fetch
npm run dev
```

`ffmpeg:fetch` 会把当前平台的 `ffmpeg` / `ffprobe` 放到 `resources/ffmpeg/<platform-arch>/`。若自动下载失败，请手动放入对应二进制。

## 脚本

| 命令 | 说明 |
|------|------|
| `npm run dev` | 开发模式 |
| `npm run build` | 编译主进程 / 预加载 / 渲染进程 |
| `npm run build:win` | 打包 Windows 安装包（输出 `release/wanmei-0.1.0-win-x64.exe`） |
| `npm run build:mac` | 打包 macOS dmg |

> Windows 打包已设置 `signAndEditExecutable: false`，避免未开启「开发人员模式」时因创建符号链接失败。本地开发未配置代码签名。NSIS 安装包支持选择安装目录（非一键安装）。
| `npm run ffmpeg:fetch` | 拉取内置 FFmpeg |

## 登录预留

`src/main/services/auth.ts` 提供 `getSession` / `login` / `logout` 与 `apiBaseUrl` 配置位。第一版固定为本地访客模式，UI 账户入口已禁用。

## UI 设计

界面规范基于 `ui-ux-pro-max` skill，主题为 Soft UI + 石板色 / 青绿；设计记录见 `design-system/wanmei/MASTER.md`（实现时配色已按工具类产品调整为 teal/slate）。
