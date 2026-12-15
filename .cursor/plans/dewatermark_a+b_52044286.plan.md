---
name: Dewatermark A+B
overview: 分两阶段提升去水印：先接入 FFmpeg removelogo 作为「精细」慢路径；再用已有 onnxruntime 跑本地 LaMa ONNX（裁剪窗口 inpaint + 回贴），替代目前仅有的 delogo 糊块效果。
todos:
  - id: phase-a-removelogo
    content: "Wire removelogo path: SVG mask → PNG → ffmpeg filter; UI qualityMode fast/quality; tests"
    status: completed
  - id: phase-b-lama-engine
    content: Add lama-inpaint utility process + model download + crop/paste frame pipeline
    status: completed
  - id: phase-b-ui-wire
    content: Wire ai mode in AiDewatermarkPage + progress/fallback; document first-run model download
    status: completed
  - id: verify
    content: Unit tests + short-clip manual checklist for three modes
    status: completed
isProject: false
---

# 去水印 A+B：removelogo + 本地 LaMa ONNX

## 问题

当前「去水印」只用 FFmpeg `delogo`（邻域插值抹平）。对半透明、大面积、复杂背景几乎都会糊成一块。仓库里已预留但未接通：

- `preferAiInpaint`（在 [dewatermark.ts](src/main/services/ai/dewatermark.ts) 里被 `void`）
- `marksToMaskSvg`（[dewatermark-marks.ts](src/shared/dewatermark-marks.ts)，给 removelogo 用）
- `sampleStepSec`、结果类型里的 `removelogo` / `ai-inpaint`

## 目标

用户可选三种质量档：

| 模式 | 算法 | 速度 | 适用 |
|------|------|------|------|
| 快速 `fast` | `delogo`（现状） | 快 | 小块实心角标 |
| 精细 `quality` | SVG mask + `removelogo` | 很慢 | 不规则/旋转框，固定台标 |
| AI `ai` | 本地 LaMa ONNX 裁窗 inpaint | 中～慢 | 半透明、复杂背景固定水印 |

文案继续强调：仅处理用户有权编辑的素材。

## 架构

```mermaid
flowchart LR
  UI[AiDewatermarkPage] --> Req[AiDewatermarkRequest]
  Req --> Job[removeWatermark]
  Job -->|fast| Delogo[ffmpeg delogo]
  Job -->|quality| Removelogo[mask SVG to PNG plus removelogo]
  Job -->|ai| Lama[extract crop LaMa ONNX paste encode]
  Delogo --> Out[output]
  Removelogo --> Out
  Lama --> Out
```

## Phase A — removelogo「精细」模式

### 算法

标记 → `marksToMaskSvg` → 栅格化为灰度 PNG → FFmpeg `[0:v][mask]removelogo` → 现有 GPU/CPU 重编码。

### 改动

- [src/main/services/ai/dewatermark.ts](src/main/services/ai/dewatermark.ts)：按 `qualityMode` 分支；写临时 mask（任务目录），结束后清理；返回 `method: 'removelogo'`。
- [src/shared/types.ts](src/shared/types.ts)：增加 `qualityMode?: 'fast' | 'quality' | 'ai'`（默认 `fast`）；保留 `preferAiInpaint` 映射到 `ai` 以兼容历史。
- [src/renderer/src/pages/AiDewatermarkPage.tsx](src/renderer/src/pages/AiDewatermarkPage.tsx)：三选一（快速 / 精细 / AI）；精细模式提示「明显更慢，建议先裁 30 秒样片」；视频时长大于 60s 时给出确认文案。
- 单测：mask 写出 + filter 参数拼装（mock `runFfmpeg`）。

### 说明

不规则铅笔/旋转框可走 mask 保形；半透明大面积仍有限，需 Phase B。

## Phase B — 本地 LaMa ONNX（`ai` 模式）

**LaMa** = Large Mask Inpainting：按遮罩区域神经网络补图，比 delogo 抹平更自然。用 ONNX 版本地跑，不引入 Python。

### 算法（固定水印优化）

1. Probe 视频；用 marks 的 AABB 扩边得到 crop window（只处理窗口，非整帧）。
2. FFmpeg 抽帧得到窗口序列；mask 同尺寸（白 = 修）。
3. 每块缩放到 512×512，ONNX LaMa 推理（Carve LaMa-ONNX，首次下载到用户数据目录）。
4. 结果贴回窗口 → 再贴回全帧；音频 `copy`；编码复用 `buildVideoEncodeArgs`。
5. 图片：单帧同路径，`method: 'ai-inpaint'`。

### 工程落点

- 新模块 `src/main/services/ai/lama-inpaint.ts`：模型路径、下载、session 懒加载。
- 推理放在 Electron `utilityProcess` / `fork`（ORT `run` 阻塞原生线程，不能占主进程）。
- 进度按帧回写 `ai-job-runner`。
- UI：选「AI」时检查模型是否就绪；未下载则提供下载按钮 + 进度；失败提示可回退精细/快速。
- `sampleStepSec`：仅作可选「抽稀预览」（默认关 = 逐帧）。
- 模型不打进安装包；`onnxruntime-node` 沿用现有 electron-builder 规则（与抠图同源）。

### 不做

ProPainter、云端逐帧 inpaint、移动台标自动跟踪（后续可加 per-frame mask）。

## 验证

- 单元：mask SVG、region clamp、mode 路由、LaMa tensor 形状辅助。
- 手动：短样片（小于 15s）分别跑 fast / quality / ai；半透明角标对比；取消任务清理临时文件。
- `npm run test` + `typecheck` 相关包绿。

## 实现顺序

1. Phase A（removelogo + UI 模式切换）— 可独立交付
2. Phase B 引擎（LaMa 进程 + 下载 + 裁窗管线）
3. Phase B UI 接线与文档
4. 测试与短样验收
