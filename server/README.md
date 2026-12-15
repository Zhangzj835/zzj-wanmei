# 万媒后端 `@wanmei/server`

Hono + SQLite（Prisma）+ 账号代理与管理 API。默认零依赖数据库文件，便于本地开发。

## 快速开始

```bash
cd server
cp .env.example .env
npm install   # 或在仓库根目录 npm install
npx prisma db push
npm run db:seed
npm run dev
```

默认：`http://127.0.0.1:8787`  
管理员：`admin` / `admin123`

## 主要路径

- `POST /v1/auth/login`
- `GET|PATCH /v1/me`、`POST /v1/me/password`、`POST /v1/me/avatar`
- `GET /v1/models`、`POST /v1/chat/completions|images/generations|audio/speech|videos/generations`
- `GET /v1/jobs/:id`
- `/admin/api/*` 用户 / 充值 / 模型 / 用量 / 流水

上游 Key 写入 `.env`。视频种子模型在无专用上游时走 mock 成片。
