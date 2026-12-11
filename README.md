# 万媒

本地多媒体处理 + AI 创作 PC 客户端（Electron + React + FFmpeg / Sharp）。

支持视频、图片、独立音频批量工具，以及 AI 脚本 / 图音视频生成与去水印。当前版本 **v0.4.1**。

开发时 `npm run dev` 会启动 Electron，同时可在浏览器打开 [http://localhost:5175/](http://localhost:5175/) 预览界面（会话列表可用；文件处理与 AI 调用仍需 Electron）。

| 版本 | 能力 |
|------|------|
| v0.2.0 | AI 脚本 / 图音视频生成、去水印 |
| v0.3.0 | 自建后端账号代理、预付积分计费、管理后台 |
| v0.4.1 | AI 脚本 / 图片 / 视频 / 配音改为会话模式（多轮记忆；配置在输入框下方） |
| v0.4.0 | 节点画布工作流（文案 → 文生图 → 图生视频 → 校验 → 拼接） |

API Key 可自备（[各厂商申请与截图说明](docs/api-keys.md)）；也可登录账号走服务端代理。

> **普通用户请直接下载安装，无需安装 Node.js、无需拉取源码、无需开发环境。**  
> Windows 下载 `.exe` 安装包，双击按向导安装即可使用。

## 下载安装（推荐）

前往 GitHub Releases 下载已打包安装包：

**https://github.com/Zhangzj835/zzj-wanmei/releases**

| 平台 | 文件 | 说明 |
|------|------|------|
| Windows | `wanmei-x.x.x-win-x64.exe` | 下载后双击安装，可自选目录，**无需开发** |
| macOS | `wanmei-x.x.x-mac-arm64.dmg`（或对应 arch） | 打开 dmg 拖入应用程序即可 |

推送 `v*` 标签后，GitHub Actions 会自动构建并上传上述安装包。

---

## 功能一览

### 视频

- 文生 / 图生短视频（可灵 / 通义万相视频 / 火山方舟 Seedance）
- 修改分辨率（可限制最大体积）
- 视频压缩（目标体积 / CRF，支持 GPU）
- 去水印（快速 delogo / 精细 removelogo / 本地 LaMa AI；多处框选 / 旋转 / 铅笔描边；[说明](docs/dewatermark.md)）
- 克隆视频（改元数据改变 MD5）
- 提取音频 / 去音轨
- 截取片段（起点帧预览）
- 格式转换（MP4 / MOV / MKV / WebM / AVI）
- 截取封面 / 多帧缩略图
- 画面裁剪 / 旋转翻转 / 多段拼接
- 视频水印（文字或 Logo）
- 导出 GIF 短预览

### 图片

- 文生图（通义万相 / OpenAI / SiliconFlow / 火山方舟 Seedream）
- 格式转换（JPG / PNG / WebP / BMP / ICO 多尺寸）
- 压缩（质量或目标体积）
- 旋转 / 翻转（含 EXIF 摆正）
- 改尺寸、裁剪
- 文字水印 / Logo 水印
- 清除 EXIF
- 拼图、抠图（纯色 / AI 去背景）

### 音频

- 文本转语音 TTS（OpenAI / 通义）
- 格式转换（MP3 / M4A / WAV / FLAC / OGG）
- 压缩（改码率）
- 截取片段（可选淡入淡出）
- 合并拼接
- 音量调节 / 响度标准化（loudnorm）
- 变速变调
- 均衡器（预设 + 自定义）
- 替换视频音轨
- 多轨混音（音量 / 延迟）
- 降噪
- 专辑封面（嵌入 / 导出 / 清除）
- 麦克风录音并导出

### 文案

- 视频脚本（DeepSeek / 通义千问 / OpenAI / 火山方舟豆包）：大纲、分镜、口播稿，可导出 Markdown

AI 相关能力需在 **设置 → AI 凭证** 填写各厂商 API Key（本机加密存储）。申请步骤与截图见 [docs/api-keys.md](docs/api-keys.md)。火山方舟还需在[方舟控制台](https://console.volcengine.com/ark)开通对应模型。也可配置 `apiBaseUrl` 登录后走账号代理（`preferAccount`）。

### 工作流

- 节点画布（React Flow）：选题 / 脚本 / 分镜拆分 / 文生图 / 图生视频 / TTS / 规则校验+人工闸门 / 拼接 / 导出
- 本地保存图与运行快照；主进程 DAG 调度，复用现有 AI 与 FFmpeg
- 模板「短视频一条龙」一键开跑

---

## 从源码开发（可选）

仅贡献代码或本地调试时需要。日常使用请走上方 **下载安装**。

### 环境要求

- Node.js 18+
- Windows 或 macOS

### 快速开始

```bash
npm install
npm run ffmpeg:fetch
npm run dev
```

`ffmpeg:fetch` 会把当前平台的 `ffmpeg` / `ffprobe` 放到 `resources/ffmpeg/<platform-arch>/`。若自动下载失败，请手动放入对应二进制。

### 常用脚本

| 命令 | 说明 |
|------|------|
| `npm run dev` | 开发模式 |
| `npm run build` | 编译主进程 / 预加载 / 渲染进程 |
| `npm run build:win` | 打包 Windows 安装包（输出 `release/wanmei-*-win-x64.exe`） |
| `npm run build:mac` | 打包 macOS dmg |
| `npm run ffmpeg:fetch` | 拉取内置 FFmpeg |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run test` | AI 层 Vitest 单测 |

> Windows 打包保持 `signAndEditExecutable: false`（避免未开「开发人员模式」时符号链接失败），通过 `scripts/after-pack.mjs` 用 rcedit 写入 `build/icon.ico` 到 exe；窗口图标来自打包进 `resources` 的 `icon.png`。`build:win` / `build:mac` 会先跑 `icons:generate`。NSIS 支持自选安装目录。

---

## 设置与历史

顶栏「设置」可配置默认输出目录、GPU、AI Key / 凭证路由、apiBaseUrl 与登录，并查看最近任务（本地 JSON）。多数工具页支持拖放选文件。

## 登录与代理

本仓 monorepo：`server/`（Hono + PostgreSQL + Prisma）、`admin/`（管理后台）。

```bash
npm install
cp server/.env.example server/.env
npm run db:push
npm run db:seed
npm run dev:server    # http://127.0.0.1:8787
npm run dev:admin     # http://127.0.0.1:5174
```

数据库默认 SQLite（`server/prisma/dev.db`），无需 Docker。

默认管理员：`admin` / `admin123`。客户端设置中填写 `apiBaseUrl=http://127.0.0.1:8787`，登录后可将凭证模式设为「优先账号代理」。支持改昵称/头像/密码与余额展示。上游 Key 配在 `server/.env`。

---

## 联系沟通

使用中有问题、建议或合作意向，欢迎通过微信联系：

<p align="center">
  <img src="docs/assets/wechat-qr.jpg" alt="微信二维码" width="220" />
</p>

<p align="center">扫码添加微信，沟通交流</p>

---

## 文档与设计

- API Key 获取（含截图）：[docs/api-keys.md](docs/api-keys.md)
- 手动验收：[docs/qa-v0.2.0.md](docs/qa-v0.2.0.md) · [docs/qa-v0.3.0.md](docs/qa-v0.3.0.md) · [docs/qa-v0.4.0.md](docs/qa-v0.4.0.md) · [docs/qa-v0.4.1.md](docs/qa-v0.4.1.md)
- 界面规范基于 `ui-ux-pro-max` skill，主题为 Soft UI + 石板色 / 青绿；设计记录见 [`design-system/wanmei/MASTER.md`](design-system/wanmei/MASTER.md)
