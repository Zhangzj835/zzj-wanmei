# 去水印说明

支持三种模式（AI → 去水印）：

| 模式 | 算法 | 速度 | 适用 |
|------|------|------|------|
| 快速 | FFmpeg `delogo` | 快 | 小块实心角标 |
| 精细 | FFmpeg `removelogo` + 遮罩 | 很慢 | 不规则/旋转框、固定台标 |
| AI | 本地 LaMa ONNX 裁窗补图 | 中～慢 | 半透明、复杂背景固定水印 |

请仅处理您有权编辑的素材。

## LaMa 模型（首次）

- 文件：Carve `lama_fp32.onnx`（约 **208MB**）
- 自动下载顺序：先 [hf-mirror.com](https://hf-mirror.com/Carve/LaMa-ONNX)（国内镜像），再 `huggingface.co` 官方源
- 下载后会校验 **SHA256** `1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6`；不匹配会删除并报错（避免 Protobuf parsing failed）
- 保存位置：应用用户数据目录下的 `models/lama/`（Windows 一般在 `%APPDATA%/wanmei/models/lama/`）
- **不打进安装包**；在去水印页选「AI」后点击下载，或首次跑 AI 任务时自动拉取
- 若出现 `Protobuf parsing failed`：点「重新下载并校验」，或浏览器手动下载后覆盖上述文件

抽稀预览（约 1 帧/秒）可更快看效果；正式导出请关闭。

## 开发说明

`onnxruntime-node` 为原生模块，已在 `package.json` 直接依赖，并由 electron-vite `externalizeDepsPlugin` 外置；若再出现 `onnxruntime_binding.node` / `dynamicRequireTargets` 报错，先确认未把该包打进 bundle，然后重启 `npm run dev`。

## 建议流程

1. 先用 15–30 秒样片对比三种模式
2. 长视频避免直接用「精细」；优先 AI 或快速
3. 框选略大于水印可见边缘，减少残留
