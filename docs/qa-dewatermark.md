# 去水印三模式手动验收

前置：`npm run ffmpeg:fetch`（若尚未）、`npm run dev`。样片建议 &lt; 15 秒、固定角标。

| 编号 | 场景 | 期望 | 状态 |
|------|------|------|------|
| D01 | 快速模式图片 | 框选后输出 `_dewatermark`，method=delogo | [ ] |
| D02 | 快速模式短视频 | 完成且可播放；GPU 编码可勾选 | [ ] |
| D03 | 精细模式短视频 | method=removelogo；不规则/铅笔框边缘优于 delogo | [ ] |
| D04 | 精细模式 &gt;60s 确认 | 弹出慢速确认；取消则不跑 | [ ] |
| D05 | AI 未下模型 | 提示下载；下载进度可见；约 208MB 完成后「已就绪」 | [ ] |
| D06 | AI 模式图片 | method=ai-inpaint；半透明角标优于 delogo | [ ] |
| D07 | AI 抽稀预览 | 勾选后更快出片（低帧率）；关闭后逐帧 | [ ] |
| D08 | 取消任务 | 处理中点取消，临时目录可清、无半成品占用 | [ ] |
| D09 | 历史恢复 | 恢复 marks 与 qualityMode | [ ] |
| D10 | `npm run test` + `typecheck` | 全绿 | [ ] |
