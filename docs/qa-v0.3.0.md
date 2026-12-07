# 万媒 v0.3.0 手动验收清单

前置：`npm install` → `npm run db:push && npm run db:seed` → `npm run dev:server`；管理端 `npm run dev:admin`。

| 编号 | 场景 | 期望 | 状态 |
|------|------|------|------|
| B01 | 管理端 admin 登录 | 进入用户页 | [ ] |
| B02 | 开户并充值 | 用户余额增加；流水有 recharge | [ ] |
| B03 | 改模型单价/启停 | 列表立即反映 | [ ] |
| B04 | 客户端填 apiBaseUrl 登录 | 会话 online；显示余额 | [ ] |
| B05 | 改昵称 / 改密 / 头像 | 成功；重新登录仍有效 | [ ] |
| B06 | preferAccount + 脚本生成 | 走代理；余额下降；用量可见 | [ ] |
| B07 | 余额不足调用 | 402 / 可读「余额不足」 | [ ] |
| B08 | 账号代理视频（mock） | 进度后成功或清晰失败 | [ ] |
| B09 | Guest + 自备 Key | 不受后端影响 | [ ] |
| B10 | `npm run test` + `npm run test:server` + typecheck | 全绿 | [ ] |
