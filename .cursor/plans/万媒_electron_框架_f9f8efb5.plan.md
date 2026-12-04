---
name: 万媒 Electron 框架
overview: 从零搭建 Electron + React 跨平台（Windows/macOS）「万媒」客户端骨架；UI 开发前先安装 GitHub 收藏最高的 UI skill（ui-ux-pro-max），再内置 FFmpeg 并落地改分辨率与克隆视频，并为后续联网登录预留接口层。
todos:
  - id: install-ui-skill
    content: 安装 nextlevelbuilder/ui-ux-pro-max-skill（uipro init --ai cursor），确认 .cursor/skills 可用后再做 UI
    status: completed
  - id: scaffold
    content: 初始化 Electron + React + TS + Vite 工程、preload 与安全窗口配置
    status: completed
  - id: shell-ui
    content: 按 ui-ux-pro-max 设计规范实现 AppShell、首页与视频两页（中文 UI）
    status: completed
  - id: ffmpeg-core
    content: 实现内置 FFmpeg/ffprobe 路径解析、spawn、进度 IPC 与平台资源目录约定
    status: completed
  - id: resolution
    content: 实现改分辨率：探测信息、预设/自定义、处理与进度 UI
    status: completed
  - id: clone
    content: 实现克隆视频：元数据改写 + 流复制、MD5 前后对比、兜底策略
    status: completed
  - id: auth-stub
    content: 预留 AuthService 与 apiBaseUrl，UI 账户入口占位
    status: completed
  - id: packaging
    content: 配置 electron-builder（win/mac）extraResources 与 README 开发/打包说明
    status: completed
isProject: false
---

# 万媒第一版：Electron + React 框架与视频双功能

## 技术选型（已确认）

- **桌面壳**：Electron（主进程 Node.js）
- **前端**：React + TypeScript + Vite
- **UI**：侧栏导航 + 功能页，中文界面；**先装 UI skill，再按 skill 规范开发**
- **视频引擎**：内置 FFmpeg / ffprobe（随安装包分发，不依赖用户本机安装）
- **目标平台**：Windows + macOS（打包用 `electron-builder`）

## 前置：安装 UI Skill（界面开发硬门槛）

选用 GitHub 上 UI 类收藏最高的专用 skill：

- 仓库：[nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)（约 15.8 万 star）
- 安装方式（Cursor 项目级）：

```bash
npm install -g ui-ux-pro-max-cli
cd d:\project\gitee\zzj-wanmei
uipro init --ai cursor
```

- 安装结果应落在项目 `.cursor/skills/`（或文档约定路径）；**任何界面相关代码（AppShell、功能页、样式/主题）动手前，必须先 Read 该 skill 的 `SKILL.md` 并按其流程（含设计系统检索/生成）执行**。
- 顺序约束：`install-ui-skill` → 工程脚手架 → 再做 `shell-ui` 与后续带 UI 的功能页；禁止在未安装、未阅读 skill 的情况下直接写界面。

## 整体架构

```mermaid
flowchart TB
  subgraph renderer [Renderer React]
    AppShell[AppShell 侧栏]
    ResPage[改分辨率页]
    ClonePage[克隆视频页]
    AuthStub[Auth 预留模块]
  end
  subgraph preload [Preload]
    API[contextBridge wanmeiAPI]
  end
  subgraph main [Main Process]
    IPC[IPC handlers]
    VideoSvc[VideoService]
    FFmpeg[Bundled FFmpeg]
    AuthSvc[AuthService stub]
  end
  AppShell --> ResPage
  AppShell --> ClonePage
  AppShell --> AuthStub
  ResPage --> API
  ClonePage --> API
  AuthStub --> API
  API --> IPC
  IPC --> VideoSvc
  IPC --> AuthSvc
  VideoSvc --> FFmpeg
```

**目录结构（拟新建）**

```
zzj-wanmei/
  package.json
  electron.vite.config.ts   # 或 vite + electron-builder 双入口
  electron/
    main.ts                 # 窗口、生命周期
    preload.ts              # 安全暴露 IPC
    services/
      ffmpeg.ts             # 解析内置二进制路径、spawn、进度解析
      video-resolution.ts   # 改分辨率
      video-clone.ts        # 改元数据克隆
      auth.ts               # 登录占位（接口 + 本地 guest 态）
  src/
    main.tsx
    App.tsx
    layouts/AppShell.tsx
    pages/ResolutionPage.tsx
    pages/ClonePage.tsx
    pages/HomePage.tsx      # 工具总览占位（图/音/视）
    services/api.ts         # 调用 window.wanmeiAPI
    types/
  resources/ffmpeg/         # win/mac 平台二进制（构建时按平台拷贝）
  README.md
```

## 框架搭建要点

1. **工程初始化**：`electron-vite` 或等价 Vite Electron 模板；TS 严格模式；路径别名。
2. **安全默认**：`contextIsolation: true`、`nodeIntegration: false`；仅通过 preload 暴露 `wanmeiAPI`。
3. **应用壳**（遵循 ui-ux-pro-max）：左侧分类（图片 / 音频 / 视频）+ 右侧功能页；先按 skill 生成/选定面向「多媒体桌面工具」的配色、字体与布局风格，再落地组件；图片/音频先占位「即将推出」；视频下挂「改分辨率」「克隆视频」。
4. **任务与进度**：主进程 FFmpeg 用 `spawn` + stderr 解析 `time=` 推送进度 IPC；渲染进程展示进度条、取消、完成后打开输出目录。
5. **打包**：`electron-builder` 配置 `extraResources` 把对应平台的 `ffmpeg`/`ffprobe` 打进安装包；运行时用 `process.resourcesPath` 定位。
6. **登录预留（第一版不实现联网）**：
   - `AuthService`：`getSession()` / `login()` / `logout()` 接口，默认返回本地 `guest` 会话。
   - 渲染层可选「账户」入口禁用或提示「后续版本开放」。
   - 预留 `apiBaseUrl` 配置位，后续接 HTTP 时只扩 `auth.ts`，不改业务页结构。

## 功能 1：修改视频分辨率

**交互**

- 选择输入视频 → 展示原始宽高/时长（ffprobe）
- 预设：1080p / 720p / 480p / 自定义宽高
- 可选「保持宽高比」（按一边缩放，另一边自动算偶数）
- 选择输出路径 → 开始处理 → 进度 → 完成

**实现要点（主进程）**

- `ffprobe` 读宽高、时长、编码
- `ffmpeg -i in -vf scale=W:H -c:a copy`（视频重编码；音频默认 copy；编码默认 `libx264`，质量用 `-crf`）
- 宽高强制为偶数，避免 yuv420 报错
- 输出文件名默认 `原名_分辨率.扩展名`

## 功能 2：克隆视频（改元数据改 MD5）

**目标**：画面/音轨尽量不变，仅改容器元数据（或极小无感改动），使文件 MD5 变化。

**交互**

- 选择输入 → 选择输出（默认同目录 `原名_clone.扩展名`）
- 一键克隆；可选展示处理前后 MD5 对比

**实现策略（默认）**

- 使用 FFmpeg **流复制** + 写入新元数据，例如：
  - `-map_metadata -1` 清旧元数据后写入 `title`/`comment`/`creation_time`（含随机或时间戳）
  - 或 `-metadata comment=wanmei-clone-<uuid>`
  - `-c copy` 避免重编码，速度快
- 若某容器对纯元数据改动仍可能 MD5 不变（极少见），回退：在文件尾写入无害 padding / 或极短静音轨差异——**优先元数据方案**，回退写在 `video-clone.ts` 内作为兜底。
- 完成后主进程算 MD5，返回 `{ before, after }` 给 UI 展示。

## 内置 FFmpeg

- 开发期：仓库 `resources/ffmpeg/{win32-x64,darwin-arm64,darwin-x64}/` 放置二进制；`ffmpeg.ts` 按 `process.platform` + `process.arch` 选路径。
- 提供脚本/文档说明如何拉取官方 static build（不把超大二进制强行塞进 git 时，可用下载脚本 + `.gitignore`，CI/本地首次运行拉取）。
- 打包：`extraResources` 只打入当前构建目标平台。

## 第一版交付范围

| 包含 | 不包含（后续） |
|------|----------------|
| 应用壳 + 路由/导航 | 真实联网登录 |
| 改分辨率 | 图片/音频工具实现 |
| 克隆视频 + MD5 对比 | 批量队列、云同步 |
| 内置 FFmpeg 路径与打包配置 | 自动更新完整上线 |
| Auth 接口占位 | 付费/会员 |

## 实施顺序

1. **安装 ui-ux-pro-max skill**（`uipro init --ai cursor`），确认 skill 文件可读
2. 初始化 Electron + React + TS 工程与基础窗口/preload
3. **阅读 skill 后**实现 AppShell + 首页/视频两页（含主题与布局）
4. 接入内置 FFmpeg 服务与进度 IPC
5. 实现改分辨率端到端
6. 实现克隆视频 + MD5 对比
7. electron-builder 跨平台打包配置与 README 运行说明
8. Auth stub + 配置预留
