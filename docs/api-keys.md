# 各厂商 API Key 获取指南

万媒支持自备各厂商 API Key（本机加密存储），也可登录账号走服务端代理。本文说明如何在各厂商控制台申请 Key，并填入万媒。

## 在万媒中填写 Key

1. 打开万媒 → 顶栏 **设置**
2. 在 **AI 凭证** 中找到对应厂商
3. 粘贴 API Key → **保存** → 可点 **测试连通**

| 厂商 | 设置中的名称 | 主要用途 |
|------|-------------|----------|
| OpenAI | OpenAI | 脚本 / 文生图 / TTS |
| DeepSeek | DeepSeek | 脚本（文案） |
| 通义（DashScope / 百炼） | 通义 | 脚本 / 文生图 / TTS / 万相视频 |
| SiliconFlow | SiliconFlow | 脚本 / 文生图 / TTS |
| 可灵 | 可灵 | 文生 / 图生视频 |
| 火山方舟 | 火山方舟 | 豆包脚本 / Seedream 图 / Seedance 视频 |

> **安全提示**：API Key 等同于账户余额权限。创建后请立即复制保存；不要发到聊天、截图或公开仓库。怀疑泄露时在控制台删除并重建。

---

## 1. DeepSeek

**入口**：[https://platform.deepseek.com](https://platform.deepseek.com)  
**文档**：[首次调用 API](https://api-docs.deepseek.com/zh-cn/)

### 步骤

1. 打开开放平台，用手机号验证码或微信扫码登录（未注册手机会自动注册）。
2. 登录后进入控制台左侧 **API keys**，点击 **Create new API key**。
3. 为 Key 命名并创建；完整 Key（`sk-` 开头）只显示一次，请立即复制。
4. 粘贴到万媒设置中的 **DeepSeek**。

建议先在平台 **Top up** 小额充值，否则调用可能因余额不足失败。

### 截图

登录 / 注册页：

![DeepSeek 登录](assets/api-keys/deepseek-01-signin.png)

官方文档中「申请一个 API key」入口：

![DeepSeek 文档](assets/api-keys/deepseek-02-docs.png)

---

## 2. OpenAI

**入口**：[https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)  
**帮助**：[Where do I find my OpenAI API key?](https://help.openai.com/en/articles/4936850-where-do-i-find-my-openai-api-key)

### 步骤

1. 注册 / 登录 [OpenAI Platform](https://platform.openai.com)。
2. 进入 **API keys**，点击 **Create new secret key**。
3. 命名后创建；完整 Key 仅显示一次，立即复制。
4. 粘贴到万媒设置中的 **OpenAI**。

国内网络访问 OpenAI 可能需要自行解决连通问题；也可改用 DeepSeek / 通义 / SiliconFlow 等国内可达厂商。

---

## 3. 通义（阿里云百炼 / DashScope）

旧版 `dashscope.console.aliyun.com` 已下线，请使用 **阿里云百炼**。

**控制台**：[https://bailian.console.aliyun.com](https://bailian.console.aliyun.com)  
**官方说明**：[获取与配置 API Key](https://help.aliyun.com/zh/model-studio/get-api-key)

### 步骤

1. 使用阿里云账号登录百炼控制台；首次使用需同意协议开通服务（可能要求实名认证）。
2. 确认地域（常用 **华北 2（北京）**）。各地域 API Key **不能混用**。
3. 进入 **API 管理 → API Key**，点击 **创建 API Key**。
4. 归属账号 / 业务空间一般用默认即可；权限建议选「全部」。
5. 创建成功后立即复制完整 Key（新版只显示一次）。
6. 粘贴到万媒设置中的 **通义**。

同一把 Key 可用于千问脚本、万相生图、TTS、万相视频等（以业务空间已授权模型为准）。

### 截图

官方获取说明：

![百炼 API Key 帮助文档](assets/api-keys/dashscope-01-help.png)

控制台 API Key 页（需登录后才能创建）：

![百炼控制台 API Key](assets/api-keys/dashscope-02-console.png)

---

## 4. SiliconFlow（硅基流动）

**入口**：[https://cloud.siliconflow.cn/account/ak](https://cloud.siliconflow.cn/account/ak)  
**文档**：[快速上手](https://docs.siliconflow.cn/cn/userguide/quickstart)

### 步骤

1. 打开 [cloud.siliconflow.cn](https://cloud.siliconflow.cn)，手机号 / 微信 / 邮箱登录。
2. 建议完成实名认证（未实名可能影响调用）。
3. 左侧进入 **API 密钥**，点击 **新建 API 密钥**。
4. 填写用途描述后创建；完整 Key（`sk-` 开头）只显示一次，立即复制。
5. 粘贴到万媒设置中的 **SiliconFlow**。

### 截图

登录页：

![硅基流动登录](assets/api-keys/siliconflow-01-login.png)

---

## 5. 可灵（Kling）

**开发者平台**：[https://klingai.com/dev](https://klingai.com/dev)  
**API Key 控制台**：[https://klingai.com/dev/api-key](https://klingai.com/dev/api-key)  
**快速入门**：[官方文档](https://klingai.com/document-api/guides/get-started/quick-start)

### 步骤

1. 访问开发者平台，用手机号或快手扫码登录（与可灵 Web 端账号一致）。
2. 按需购买视频 / 图像 **API 资源包**（或领取试用包）；无额度时调用会失败。
3. 打开 [API Key 控制台](https://klingai.com/dev/api-key)，点击 **+ 新建 API Key**。
4. 命名并确认；完整 Key 只显示一次，立即复制。
5. 粘贴到万媒设置中的 **可灵**（Bearer 鉴权，直接粘贴 Key 即可）。

> **说明**（与[官方鉴权文档](https://klingai.com/document-api/api/get-started/authentication)一致）：
>
> - 域名：`https://api-beijing.klingai.com`
> - 鉴权：`Authorization: Bearer <API Key>`（`Bearer` 与 Key 之间有一个空格）
> - Key 须在 [开发者控制台](https://klingai.com/dev/api-key) 新建，通常以 `api-` 开头；**不要**填旧版 AccessKey / SecretKey
> - 粘贴后请点 **保存**（或直接点 **测试连通**，会自动保存输入框中的新 Key）
> - 若开启了 IP 白名单，请把本机公网出口 IP 加进去

### 截图

登录：

![可灵登录](assets/api-keys/kling-01-login.png)

快速入门文档：

![可灵快速入门](assets/api-keys/kling-02-quickstart.png)

开发者平台首页：

![可灵开发者平台](assets/api-keys/kling-03-dev-home.png)

控制台登录说明：

![可灵控制台登录](assets/api-keys/kling-04-console-login.png)

新建 API Key：

![可灵创建 Key](assets/api-keys/kling-05-create-key.png)

复制 Key（仅显示一次）：

![可灵复制 Key](assets/api-keys/kling-06-copy-key.png)

密钥管理（启用 / 禁用 / 删除）：

![可灵管理 Key](assets/api-keys/kling-07-manage-key.png)

---

## 6. 火山方舟（Volcengine Ark）

**控制台**：[https://console.volcengine.com/ark](https://console.volcengine.com/ark)  
**API Key 管理**：[直达](https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey)  
**官方说明**：[获取 API Key 并配置](https://docs.volcengine.com/docs/ark/api-key?lang=zh)

### 步骤

1. 登录火山引擎，进入 **火山方舟** 控制台。
2. （可选）左下角切换目标 **项目空间**。
3. 左侧选择 **API Key 管理**，点击 **创建 API Key**。
4. 填写名称（可限制 Model ID / IP），创建后复制 Key。
5. 粘贴到万媒设置中的 **火山方舟**。

使用前请在方舟控制台开通对应模型（如豆包、Seedream、Seedance），否则会鉴权或开通失败。

### 截图

官方获取说明：

![火山方舟文档](assets/api-keys/volcengine-01-docs.png)

控制台 API Key 管理入口（登录后可创建）：

![火山方舟控制台](assets/api-keys/volcengine-02-console.png)

---

## 填入万媒后如何验证

1. 设置页对应该厂商点 **测试连通**。
2. 或直接打开对应工具（如视频脚本、文生图、文生视频）跑一次小任务。
3. 若失败，优先检查：Key 是否完整、余额 / 资源包、模型是否已开通、网络是否可达。

## 不想自备 Key？

可自建本仓 `server/` 后端，在设置中填写 `apiBaseUrl` 并登录，将凭证模式设为 **优先账号代理**。详见 README「登录与代理」。
