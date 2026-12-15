---
name: 本地ONNX生图
overview: 在现有文生图模块新增 `local` 厂商：应用内用 onnxruntime-node 子进程跑公开 ONNX 模型；支持下载 SD-Turbo（快）与 SD 1.5 FP16（文生图+图生图），对齐现有 LaMa 下载/校验模式。
todos:
  - id: types-provider
    content: AiProviderId=local、本地模型状态类型、local provider catalog + 注册
    status: completed
  - id: router-key
    content: resolveRoute / listProviderStatuses / useAiModels.hasAnyKey 免 Key 与能力过滤
    status: completed
  - id: model-download
    content: local-image-model：双模型清单、多文件下载、校验、IPC 进度
    status: completed
  - id: sd-worker
    content: local-image-worker：ORT 文生图/图生图管线 + session + electron-vite 入口
    status: completed
  - id: ui-image-page
    content: 文生图页本地模型管理卡片与发送门禁；preload/mock 对齐
    status: completed
  - id: tests
    content: catalog/params 与 local 路由单测
    status: completed
isProject: false
---

# 本地 ONNX 文生图 / 图生图

## 目标

在「文生图」页增加**本地生图**：公开 ONNX 模型可下载到本机，无需 API Key；支持 **文生图** 与 **图生图**（按模型能力）。

锁定方案：

- 推理：**应用内 ONNX**（`onnxruntime-node` + worker 子进程，对齐 LaMa）
- 首批模型：**SD-Turbo** + **SD 1.5 FP16**（目录可选下载、按已装模型切换）

## 公开模型目录（内置清单）

| 模型 ID | 来源（HF，国内优先镜像） | 约体积 | 能力 |
| --- | --- | --- | --- |
| `sd-turbo` | `schmuell/sd-turbo-ort-web`（text_encoder / unet / vae_decoder + CLIP tokenizer） | ~2.3GB | 文生图，512×512，1–4 步 |
| `sd-1.5-fp16` | `nmkd/stable-diffusion-1.5-onnx-fp16`（含 vae_encoder） | ~2.1GB | 文生图 + 图生图，512 档，负面词 / seed / strength |

存储目录：`app.getPath('userData')/models/local-image/{modelId}/`（与 LaMa 的 `models/lama` 同级）。下载逻辑复用 [lama-model.ts](src/main/services/ai/lama-model.ts) 的 Node `http(s)` 流式下载、多源回退（`hf-mirror.com` → `huggingface.co`）、进度事件、可选 SHA/体积校验。

## 架构

```mermaid
flowchart LR
  UI[AiImageGenPage] -->|IPC generate / download| Main[generateImages + local provider]
  Main --> Router[resolveRoute local 免 Key]
  Router --> LocalProv[providers/local.ts]
  LocalProv --> Session[local-image-session]
  Session --> Worker[local-image-worker]
  Worker --> ORT[onnxruntime-node]
  UI -->|download status| ModelMgr[local-image-model]
  ModelMgr --> Disk["userData/models/local-image"]
  Disk --> Worker
```

## 主进程改动

1. **类型**：[src/shared/types.ts](src/shared/types.ts)  
   - `AiProviderId` 增加 `'local'`  
   - 增加本地模型状态类型（如 `LocalImageModelInfo` / `LocalImageCatalogStatus`：id、ready、sizeBytes、expectedBytes、supportsImg2Img 等）

2. **厂商**：[src/main/services/ai/providers/local.ts](src/main/services/ai/providers/local.ts)（新建）  
   - `capabilities: ['image']`，`defaultBaseUrl: ''`  
   - catalog 两条模型 + `AiImageModelParams`（尺寸、负面词、seed、`maxReferenceImages`：Turbo=0，SD1.5=1，`refStrength`）  
   - `generateImage`：读本地文件 → 调 session/worker → 返回 `{ images: [{ bytes, mime, ext }] }`  
   - 注册进 [providers/index.ts](src/main/services/ai/providers/index.ts)

3. **路由**：[ai-router.ts](src/main/services/ai/ai-router.ts)  
   - `providerId === 'local'`：**不要求 API Key**，直接 `ctx: { apiKey: 'local', baseUrl: '' }`  
   - `listProviderStatuses`：`local` 恒为 `configured: true`（且账号代理列表仍可并列展示云厂商）

4. **模型管理**（新建，镜像 LaMa）：  
   - `local-image-model.ts`：目录、文件清单、`getStatus` / `downloadModel(modelId)` / `assertReady`  
   - `local-image-session.ts` + `local-image-worker.ts`：fork 推理（勿阻塞主进程）  
   - [electron.vite.config.ts](electron.vite.config.ts) 增加 `local-image-worker` 入口（同 `lama-worker`）

5. **Worker 推理管线（自研轻量 SD pipeline）**  
   - CLIP tokenize：随模型下载 tokenizer（`vocab.json` / `merges.txt` 或 HF tokenizer 文件），主/子进程内轻量 BPE，**不引入完整 Python**  
   - 文生图：text_encoder → 噪声 latents → UNet 循环（Turbo：Euler / 少步；1.5：DDIM/PNDM 配置随 `scheduler/`）→ vae_decoder → PNG（sharp）  
   - 图生图（仅 `sd-1.5-fp16`）：vae_encoder → 按 `refStrength` 加噪 → 同 UNet 循环 → decode  
   - GPU：复用现有 GPU 能力探测；Windows 优先尝试 DirectML EP，失败回退 CPU（与 LaMa 策略一致处保持一致）  
   - 进度：按 step 回传 percent/message

6. **IPC / preload**：[register-ipc.ts](src/main/services/ai/register-ipc.ts)、[preload/index.ts](src/preload/index.ts)  
   - `ai:localImageModelStatus` / `ai:downloadLocalImageModel` / 进度事件  
   - 现有 `ai:generateImages` / conversation turn **无需改协议**，走 local provider 即可

## UI 改动

1. [AiImageGenPage.tsx](src/renderer/src/pages/AiImageGenPage.tsx)  
   - 选中 `local:*` 时展示「本地模型」卡片：未下载 → 下载按钮+进度；已就绪 → 可强制重下；未就绪禁止发送  
   - 参考图区：仅 SD1.5 显示（由现有 `params.maxReferenceImages` 驱动 [AiImageParamFields](src/renderer/src/pages/ai/AiImageParamFields.tsx)）

2. [useAiModels.ts](src/renderer/src/pages/ai/useAiModels.ts)  
   - `hasAnyKey` 改为：**当前 capability 下存在已配置厂商的模型**（`local` 算已配置）  
   - 避免「仅装了本地生图」时脚本/视频页误判已有 Key

3. [AiKeyGate](src/renderer/src/pages/ai/AiKeyGate.tsx) 文案可微调：无云 Key 时可提示「或选择本地生图并下载模型」（仅 image 页传入更贴切文案亦可）

4. 浏览器 mock：[wanmeiApiBrowserMock.ts](src/renderer/src/browser/wanmeiApiBrowserMock.ts) 补本地模型 IPC 桩，避免浏览器预览报错

## 测试与校验

- 扩展 [image-model-params.test.ts](src/main/services/ai/providers/image-model-params.test.ts)：local catalog 含两条、params 正确  
- `ai-router` 单测：`local` 免 Key  
- 手动验收：下载 SD-Turbo → 文生图；下载 SD1.5 → 文生图 + 参考图生图；取消下载；CPU 回退不崩

## 明确不做（本波）

- Flux / SDXL / 自定义 LoRA 商店  
- ComfyUI / WebUI 外挂、内嵌 Python  
- 账号代理侧的「云端伪本地」
