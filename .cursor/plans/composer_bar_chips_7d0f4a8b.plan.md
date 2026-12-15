---
name: Composer bar chips
overview: 按方案 A：把四个 AI 会话页的配置从「一个摘要芯片 + 上方大表单」改为「栏内独立芯片下拉」；复杂项（参考图、负面提示、输出目录等）收进「更多」弹出层。
todos:
  - id: chip-select
    content: 新增 AiComposerChipSelect（pill 触发 + 上浮下拉）
    status: completed
  - id: composer-box
    content: 扩展 AiComposerBox：barChips + 更多弹出，去掉上方大面板
    status: completed
  - id: css
    content: 更新 components.css 芯片/弹出层样式
    status: completed
  - id: image-page
    content: 图片页：尺寸/张数等栏内芯片 + 更多
    status: completed
  - id: video-page
    content: 视频页：模式/时长/比例/分辨率栏内芯片 + 更多
    status: completed
  - id: script-audio
    content: 脚本页与配音页同步栏内芯片
    status: completed
  - id: verify
    content: typecheck 冒烟
    status: completed
isProject: false
---

# Composer 栏内独立配置芯片

## 目标布局

```
[附件] [模块] [模型▾] [尺寸▾] [张数▾] … [更多›]          [发送]
```

尺寸、张数、语速、比例等**可枚举/可步进的参数**各自成芯片，点开下拉即改；**多控件/文件选择类**进「更多」。去掉输入框上方的 `ai-composer__params-panel` 大表单。

## 核心改动

### 1. 新组件 `AiComposerChipSelect`

新建 [`src/renderer/src/pages/ai/AiComposerChipSelect.tsx`](src/renderer/src/pages/ai/AiComposerChipSelect.tsx)，对齐现有 [`AiModelSelect`](src/renderer/src/components/AiModelSelect.tsx) 的触发器样式与点击外部关闭：

- Props：`label`（芯片展示文案）、`options: {id,label}[]`、`value`、`onChange`、`disabled`、可选 `title`
- 触发器复用 `.ai-composer__param-chip` 视觉；列表浮层向上弹出（避免贴底被裁切）
- 张数等可用 `options` 生成（如 `params.n.min..max`）

### 2. 扩展 [`AiComposerBox`](src/renderer/src/pages/ai/AiComposerBox.tsx)

- 新增 `barChips?: React.ReactNode`：插在模型芯片与「更多」之间
- 保留 `paramsPanel` / `paramsOpen`，但改为**锚定在「更多」芯片旁的弹出层**（`ai-composer__more-popover`），不再渲染上方整宽 `params-panel`
- 去掉单独的 `paramsSummary` 摘要芯片；「更多」按钮文案固定为「更多」，有未默认复杂项时可加小圆点提示（参考图已选等）
- 点击外部 / Esc 关闭更多面板

### 3. 样式 [`components.css`](src/renderer/src/styles/components.css)

- 栏内芯片统一 pill 样式；下拉列表 `position: absolute; bottom: 100%`
- 删除或停用上方 `.ai-composer__params-panel` 用法
- 窄屏 `flex-wrap` 保持可用

### 4. 各页芯片拆分

| 页面 | 栏内独立芯片 | 「更多」面板 |
|------|-------------|-------------|
| 图片 [`AiImageGenPage`](src/renderer/src/pages/AiImageGenPage.tsx) | 尺寸、张数；有则加画质、风格 | 负面提示、参考图/模式/强度、种子、透明背景、输出目录、模型说明 |
| 视频 [`AiVideoGenPage`](src/renderer/src/pages/AiVideoGenPage.tsx) | 输入模式、时长、比例、分辨率、生成 mode（按模型能力显示） | 首帧/尾帧/参考媒体、omni 任务类型、输出目录 |
| 脚本 [`AiScriptPage`](src/renderer/src/pages/AiScriptPage.tsx) | 模板、目标时长 | 风格文案 |
| 配音 [`AiAudioGenPage`](src/renderer/src/pages/AiAudioGenPage.tsx) | 音色、语速、格式 | 试听播放器、输出目录 |

[`AiImageParamFields`](src/renderer/src/pages/ai/AiImageParamFields.tsx) / [`AiVideoParamFields`](src/renderer/src/pages/ai/AiVideoParamFields.tsx) 可加 `variant: 'bar' | 'more'` 或拆出「仅更多区」子集，避免整表再塞进栏里；优先在页面里直接组 `barChips`，「更多」复用精简后的字段块，少改共享逻辑。

## 验收

- 图片页栏内可直接改尺寸/张数，无需先开大面板
- 四个 AI 页交互一致；发送逻辑与现有 params 提交不变
- `npm run typecheck` 通过
