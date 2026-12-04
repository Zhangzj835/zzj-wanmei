---
name: FFmpeg能力扩展盘点
overview: 基于现有万媒视频模块（改分辨率 / 压缩 / 克隆）与通用 FFmpeg 封装，盘点可继续落地的视频/音频处理能力，并给出与产品定位匹配的下一波推荐功能。
todos:
  - id: confirm-scope
    content: 用户确认下一波要实现的 FFmpeg 功能范围（提取音频单独做，或按推荐第一波 5 项）
    status: completed
  - id: implement-batch
    content: 按确认范围：types + service + IPC + 页面 + 导航，复用现有批量/进度模式
    status: completed
isProject: false
---

# FFmpeg 视频模块可扩展能力盘点

## 现状

已落地（均走 [`src/main/services/ffmpeg.ts`](src/main/services/ffmpeg.ts) 的 `runFfmpeg` / `runFfprobeJson`）：

| 功能 | 服务 |
|------|------|
| 改分辨率（含体积二次压缩） | [`video-resolution.ts`](src/main/services/video-resolution.ts) |
| 按体积/CRF 压缩 + GPU | [`video-compress.ts`](src/main/services/video-compress.ts) |
| 克隆（元数据改 MD5） | [`video-clone.ts`](src/main/services/video-clone.ts) |
| 媒体探测 | [`video-probe.ts`](src/main/services/video-probe.ts) |

侧栏「音频 / 图片」仍为占位（[`AppShell.tsx`](src/renderer/src/layouts/AppShell.tsx)、[`PlaceholderPage.tsx`](src/renderer/src/pages/PlaceholderPage.tsx)）。批量任务、进度 IPC、默认输出路径命名等模式可直接复用。

## FFmpeg 还能做什么（按产品价值分组）

### A. 音视频分离 / 合成（与「音频提取」同族，优先）

- **提取音频**：`ffmpeg -i in -vn -c:a copy/aac/mp3 out.m4a|mp3|wav`
- **去音轨 / 静音视频**：`-an` 或静音滤镜，保留画面
- **替换音轨**：视频 + 外部音频合成（对齐时长、裁切/淡入淡出）
- **音视频合并**：独立视频轨 + 音频轨 mux
- **提取音轨信息**：声道数、采样率、比特率（扩展现有 probe）

### B. 时间轴编辑（高频工具）

- **剪切 / 截取片段**：`-ss` / `-to`（可先 copy 快切，再精确重编码）
- **拼接多段**：concat demuxer 或 filter
- **变速**：`setpts` + `atempo`（画面/音频同步）
- **倒放**：`reverse`（短视频可用；长视频成本高）

### C. 画面处理

- **裁剪**：`crop=w:h:x:y`
- **旋转 / 翻转**：`transpose` / `hflip` / `vflip`（含纠正手机竖屏 metadata）
- **加水印 / 贴图**：`overlay`
- **调速 + 定格**：选帧、GIF/WebP 动图导出
- **截图 / 缩略图**：单帧或按间隔雪碧图（`fps=1/N`）
- **去黑边 / pad 补边**：`cropdetect` + `pad`

### D. 格式与封装

- **格式转换**：mp4 / mov / mkv / webm / avi 互转
- **仅改封装不重编码**：`-c copy`（快，类似克隆但面向格式）
- **H.264 / H.265 / AV1 转码**：复用现有 GPU 编码路径（[`gpu.ts`](src/main/services/gpu.ts)）
- **抽取裸流**：仅视频轨、仅音频轨

### E. 面向「发布 / 平台」的实用项

- **导出 GIF / 无声短预览**
- **统一帧率**（如 30fps）
- **响度标准化**（`loudnorm`，利于播客/短视频）
- **字幕烧录 / 软字幕封装**：`subtitles` filter 或 `-c:s mov_text`

## 与现有架构的契合度

```mermaid
flowchart LR
  UI[功能页批量UI] --> API[wanmeiAPI]
  API --> IPC[main IPC batch]
  IPC --> Svc[video-xxx.ts]
  Svc --> FF[runFfmpeg / probe]
```

新功能可沿用同一套路：`shared/types` 选项 → main service → `*Batch` IPC → 页面（文件多选 + 输出目录 + 进度）。音频类可挂在侧栏「音频」下，也可作为「视频工具」子项（如「提取音频」从视频入口更自然）。

## 推荐下一波（默认优先级）

结合万媒「本地多媒体工具台」、已有压缩/分辨率能力，以及你举的「音频提取」例子，建议先做这 5 个（实现成本低、复用高）：

1. **提取音频**（mp3 / m4a / wav；可选重编码或 copy）
2. **视频去音轨**
3. **截取片段**（起止时间）
4. **格式转换**（容器互转，优先 `-c copy`，失败再重编码）
5. **截取封面/多帧缩略图**

其后第二波：裁剪、旋转、拼接、替换音轨、加水印、导出 GIF。

第三波（更重或偏专业）：字幕烧录、响度标准化、动图精细参数、长视频倒放等。

## 若落地「提取音频」时的大致落点

- 新服务：`src/main/services/video-extract-audio.ts`（或 `audio-extract.ts`）
- 类型：`ExtractAudioOptions`（格式、码率、是否 copy）
- IPC：`video:extractAudioBatch`（与 compress/clone 同模式）
- UI：侧栏「视频」新增「提取音频」，或启用「音频」分区首个真实工具
- 输出命名：`原名_audio.mp3` 等（对齐 `_compressed` / `_clone`）

## 说明

本计划是**能力盘点 + 推荐优先级**，尚未改代码。确认你希望实现的具体功能（例如只做「提取音频」，或按上述第一波 5 项）后，再拆实现任务。
