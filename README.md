# SUPERART (LOVARTFAKE)

AI 设计工作站 — 无限画布 + 智能 Mark + 一键脚本 + 品牌物料包。

基于 Next.js 16.2.2 + React 19 + Zustand 5 + @xyflow/react 12 + better-sqlite3 + NextAuth v5。

文档:
- [PRD-v2.md](PRD-v2.md) — 当前迭代规格(M1~M6 路线图)
- [progress.md](progress.md) — 时间线 / 已完成事项
- [bug.md](bug.md) — 已知 bug 与状态

---

## 本地开发

```bash
npm install
cp .env.local.example .env.local   # (没有就手写,见下文)
npm run dev                        # 默认 http://localhost:4603
```

如果还没建过数据库,首次启动会自动在 `data/superart.db` 建好(SQLite,本地文件)。

### 必填环境变量

`.env.local`:

```
# next-auth
AUTH_SECRET=<openssl rand -base64 32 生成的随机字符串>

# 模型 API(任选其一,默认走 Gemini via apiyi 中转)
API_BASE_URL=https://api.apiyi.com/v1beta
GEMINI_API_KEY=<你的 key>
OPENAI_API_KEY=<同 key 也走 OpenAI 协议>
```

### 可选:Google OAuth 登录

如果想启用 Google 一键登录(否则用邮箱+密码注册即可),需要在 `.env.local` 加:

```
AUTH_GOOGLE_ID=<your-google-client-id>
AUTH_GOOGLE_SECRET=<your-google-client-secret>
```

**怎么拿到这两个值:**

1. 进 [Google Cloud Console](https://console.cloud.google.com/)
2. 新建项目(或选已有项目)
3. 左边栏 → "API 和服务" → "凭据" → "创建凭据" → "OAuth 2.0 客户端 ID"
4. 应用类型选 **Web 应用**
5. **已获授权的重定向 URI** 填:
   - 开发:`http://localhost:4603/api/auth/callback/google`
   - 生产:`https://你的域名/api/auth/callback/google`
6. 创建后页面会显示 client ID 和 client secret,复制粘贴到 `.env.local`
7. 重启 dev server,登录页会自动出现"使用 Google 账号登录"按钮

未配置时,登录页只显示邮箱+密码登录,**不影响其他功能**。

### 默认登录方式

不需要 Google,也能直接走 **邮箱+密码注册**:
- 进 http://localhost:4603/register
- 填邮箱 + 密码(≥8 位)+ 昵称 → 自动登录

dev 环境额外提供"本地开发登录"(填邮箱无需密码),仅 NODE_ENV !== 'production' 时启用。

---

## 项目结构

```
app/
  ├─ login/            登录页(邮箱密码 + Google + Dev)
  ├─ register/         注册页(邮箱密码)
  ├─ account/          账号中心(改密码 / 解绑 / 退出 / Credits)
  ├─ project/[id]/     PS Shell 编辑器(SmartCanvas + WorkflowCanvas)
  ├─ projects/         项目列表
  ├─ settings/         全局设置
  └─ api/auth/         NextAuth catch-all route

components/
  ├─ SmartCanvas.tsx       像素编辑画布(Mark / Region / SAM)
  ├─ WorkflowCanvas.tsx    节点工作流画布(@xyflow/react)
  ├─ LayerTree.tsx         图层 + 素材 + 文字 + AI 工具组
  ├─ MarkActionsContext.tsx Mark 回调全局 Context
  └─ ps/                   Photoshop 风格组件库 (PSMenuBar / PSToolPalette / ...)

lib/
  ├─ db-schema.ts          Drizzle schema
  ├─ db-sqlite.ts          better-sqlite3 连接
  ├─ db.ts                 高层 CRUD
  ├─ auth-helpers.ts       user CRUD + 密码 + 迁移工具
  ├─ password.ts           bcryptjs 包装(纯函数,可测)
  ├─ store.ts              Zustand 主 store
  ├─ workflow-store.ts     Workflow 节点 store
  └─ scripts/              智能脚本注册中心(M4 引入)

hooks/
  └─ useGenerateImage.ts   核心生成 hook(P0-4 last-write-wins)
```

---

## 测试 / 构建

```bash
npx tsc --noEmit       # 类型检查
npx vitest run          # 单测
npx next build          # 生产构建
npx next dev --port 4603  # dev server (= npm run dev)
```

Electron 桌面壳:`npm run desktop` / `npm run build:mac`(参考 [main.js](main.js))。

---

## 许可

私有项目。
