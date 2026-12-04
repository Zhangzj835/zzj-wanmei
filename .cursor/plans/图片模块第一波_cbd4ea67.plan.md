---
name: 图片模块第一波
overview: 落地图片模块第一波 5 项能力（格式转换含 ICO、压缩、旋转/翻转、改尺寸、文字水印），技术栈用 Sharp + png-to-ico，交互与 IPC 完全对齐现有视频批量工具模式。
todos:
  - id: deps-probe-nav
    content: 加 sharp/png-to-ico；image-probe + openImages；AppShell/App 图片分区与 5 路由
    status: completed
  - id: image-convert
    content: 格式转换服务/IPC/页面（含多尺寸 ICO）打通批量进度
    status: completed
  - id: image-compress-rotate
    content: 压缩 + 旋转/翻转：types、service、IPC、页面
    status: completed
  - id: image-resize-watermark
    content: 改尺寸 + 文字水印：types、service、IPC、页面
    status: completed
  - id: homepage-verify
    content: 更新 HomePage 卡片与文案；typecheck + 样例验证
    status: completed
isProject: false
---

# 图片模块第一波实现计划

## 范围（已锁定）

实现这 5 个工具，侧栏「图片」从占位改为真实入口：

1. **格式转换**（jpg / png / webp / bmp / **ico**；ICO 默认打 16+32+48+256 多尺寸）
2. **压缩**（质量档或目标体积 MB）
3. **旋转 / 翻转**（90/180/270、水平/垂直；默认按 EXIF 摆正后再操作）
4. **改尺寸**（固定宽度等比 / 指定宽高；最长边限制）
5. **文字水印**（文案、九宫格位置、透明度、字号、颜色）

不做：裁剪 UI、图片 logo 水印、清 EXIF 独立页、拼图、抠图（后续波次）。

## 技术选型

- 图片处理用 **`sharp`**（改尺寸、旋转、压缩、webp/jpg/png/bmp、元数据探测）。
- ICO 用 **`png-to-ico`**：先由 sharp 生成多尺寸 PNG，再打包为 `.ico`。
- **不**走 FFmpeg 做静态图主路径（避免与视频职责混杂；文字水印与 ICO 在 FFmpeg 上体验差）。
- Electron 原生模块：安装后用 `electron-builder` / `@electron/rebuild` 对齐当前 Electron ABI；`package.json` 增加 sharp、`png-to-ico` 依赖，必要时加 `postinstall` rebuild。

## 架构（对齐视频模块）

```mermaid
flowchart LR
  UI[image pages] --> API[wanmeiAPI]
  API --> IPC[image star IPC]
  IPC --> Svc[image-xxx.ts]
  Svc --> Sharp[sharp / png-to-ico]
  IPC --> Batch[runBatchTask]
```

复用 [`src/main/services/batch-runner.ts`](src/main/services/batch-runner.ts) 的 `runBatchTask` / `task:progress` / `task:cancel`；页面继续用 `PageHeader` + `ProgressBar` + 文件列表 + 输出目录模式（参考 [`ConvertPage.tsx`](src/renderer/src/pages/ConvertPage.tsx)）。

## 关键落点

| 层 | 内容 |
|----|------|
| 类型 | [`src/shared/types.ts`](src/shared/types.ts)：`ImageInfo`、各 `Image*Options`/`Result`、`ImageFormat` 等 |
| 服务 | `src/main/services/image-probe.ts`、`image-convert.ts`、`image-compress.ts`、`image-rotate.ts`、`image-resize.ts`、`image-watermark.ts` |
| IPC | [`src/main/index.ts`](src/main/index.ts)：`dialog:openImages`、`image:probe`、各 `image:default*Path`、各 `image:*Batch` |
| Preload | [`src/preload/index.ts`](src/preload/index.ts) 暴露对应 `wanmeiAPI` |
| UI | `ImageConvertPage` / `ImageCompressPage` / `ImageRotatePage` / `ImageResizePage` / `ImageWatermarkPage` |
| 导航 | [`AppShell.tsx`](src/renderer/src/layouts/AppShell.tsx) 新增「图片」分区；[`App.tsx`](src/renderer/src/App.tsx) 路由；[`HomePage.tsx`](src/renderer/src/pages/HomePage.tsx) 用图片卡片替换「即将推出」 |

## 功能规格要点

**探测** `probeImage`：宽、高、格式、体积、是否含 orientation；列表页选图后展示。

**格式转换**：输入常见静图；输出选格式。ICO：生成 `[16,32,48,256]` PNG 再 `png-to-ico`；输出后缀 `_converted.ico` 等。

**压缩**：优先 `maxSizeMB`（二分 quality）；否则固定 quality（默认约 80）。PNG 走压缩级别 / 可选转 jpg 提示不在第一波强制。输出 `_compressed`。

**旋转**：角度 + 翻转开关；处理前 `rotate()` 自动依 EXIF。输出 `_rotated`。

**改尺寸**：`scaleMode`: `maxEdge` | `fixedWidth` | `exact`；`maxEdge` 限制最长边。输出 `_resized`。

**水印**：`text`、`position`（tl/tc/tr/ml/mc/mr/bl/bc/br）、`opacity`、`fontSize`、`color`；sharp SVG overlay 合成。输出 `_watermark`。

**选文件**：新增 `IMAGE_FILTERS`（jpg/jpeg/png/webp/bmp/gif/tif/heic 等；HEIC 若 sharp 构建不含 libvips heif 则探测失败时给出明确错误，不强依赖）。

## 实现顺序

1. 依赖 + `image-probe` + `dialog:openImages` + 导航骨架（5 路由空壳可先接 convert）
2. convert（含 ICO）完整通一条批量链路
3. compress / rotate / resize / watermark 按同一模板复制落地
4. 更新 HomePage 文案与图片工具卡片
5. `npm run typecheck`；本地各工具跑 1～2 个样例文件验证

## 非目标说明

音频模块、图片第二波（裁剪、logo 水印、清 EXIF）不在本次；计划确认后按上表编码，不再扩范围。
