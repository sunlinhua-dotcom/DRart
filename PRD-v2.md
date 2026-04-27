# SUPERART (LOVARTFAKE) — 产品需求文档 v2.0

> 版本:v2.0 · 2026-04-26
> 替代:[PRD.md](PRD.md) v1.0(那份是"恢复任务清单",已基本完成)
> 范围:从"恢复+收尾"切换到"迭代成型",围绕用户给出的 7 大核心需求 + 竞品调研 + Token 经济性贯穿设计
> 验证基线:`npm run dev` → http://localhost:4603

---

## 目录

- [§0 产品定位 & 差异化主张](#0-产品定位--差异化主张)
- [§1 核心设计原则 — Token 经济性 + 成本透明](#1-核心设计原则--token-经济性--成本透明)
- [§2 现状盘点(对照 7 大需求)](#2-现状盘点对照-7-大需求)
- [§3 横切基础设施 — BatchStrategy 框架](#3-横切基础设施--batchstrategy-框架)
- [§4 Phase A · 账号体系完整化](#4-phase-a--账号体系完整化)
- [§5 Phase B · 数据层升级](#5-phase-b--数据层升级)
- [§6 Phase C · 智能 Mark v2(批量重绘 token 优化)](#6-phase-c--智能-mark-v2批量重绘-token-优化)
- [§7 Phase D · 智能脚本库 + Grid 引擎](#7-phase-d--智能脚本库--grid-引擎)
- [§8 Phase E · 品牌素材管理](#8-phase-e--品牌素材管理)
- [§9 Phase F · UI 全面收口](#9-phase-f--ui-全面收口)
- [§10 数据库总图](#10-数据库总图目标-schema)
- [§11 实施路线(分迭代周)](#11-实施路线分迭代周)
- [§12 验收矩阵](#12-验收矩阵)
- [§13 不做 / 暂缓清单](#13-不做--暂缓清单)
- [§14 风险登记](#14-风险登记)
- [§15 修订记录](#15-修订记录)

---

## §0 产品定位 & 差异化主张

### 0.1 一句话定位

**SUPERART 是面向中国本土设计师 / 品牌方 / 跨境电商的"无限画布 AI 设计工作站"** —— 把 LOVART 的 ChatCanvas、Recraft 的 Brand Kit、Krea 的节点工作流、Adobe Firefly 的 Custom Models、Photoshop 的 Generative Fill **聚合**在一个 **本地优先(Electron)+ 云模型混合 + Token 经济性透明** 的桌面级 app 里,主打"一次上传 → 完整品牌物料包"的产线化输出。

### 0.2 与 LOVART 的差异化(基于竞品调研)

LOVART 用户最大的 dunk 集中在 5 点(参考 Trustpilot / Reddit / WeShop AI 评测):

| LOVART 痛点 | SUPERART 解法 |
|---|---|
| Credits 黑盒 + 频繁涨价 | **出图前预算可见** + credits 滚存 + 一次订阅多设备多并发(详见 §1) |
| Relax 队列排 30min+ | 本地 Electron 壳 + 本地 ComfyUI 兜底,云端模型超时自动降级 |
| 自动化批量被风控 | 提供合规 **批量 API + CSV 模式**,可见可控 |
| 海外定位为主,中文海报字差 | 集成 **HunyuanImage 3.0 / Qwen-Image 2.0 / Kolors 2.0** |
| ChatCanvas 不擅长结构化产线 | 提供 **节点工作流视图 ↔ ChatCanvas 双视图**,新手用 chat,熟手切节点 |

### 0.3 用户画像

| 角色 | 核心场景 | 付费意愿 |
|---|---|---|
| 品牌设计师 | 上传 Logo + 一张产品图 → 产出完整品牌物料包(VI 手册级) | 高($30~$100/月) |
| 跨境电商运营 | 一张产品图 → 多视角主图 + 详情页 + 社媒九宫格 + 投流短视频 | 极高(批量需求) |
| 自媒体 / 社媒小编 | 文字海报、节庆配图、推文配图 | 中($10~$30/月) |
| 独立创作者 | 概念稿、风格探索、Mark + 局部重绘 | 中 |

---

## §1 核心设计原则 — Token 经济性 + 成本透明

> **这是贯穿所有 Phase 的设计宪法。任何新功能上线前必须回答:这个功能消耗多少 token?用户能不能在调用前看到精确成本?有没有更便宜的等效方案?**

### 1.1 三条不可妥协的基本原则

**原则 1:任何 AI 调用前,UI 必须显示精确预算**

- 不允许"等调用完了再扣钱"
- 不允许"约 X credits"模糊报价
- 显示项必须包含:① 输入 token(prompt + 图片 base64 字节折算)② 输出 token(预估)③ 模型档位(image/lite/image-pro)④ 总 credits ⑤ 当前余额扣除后剩余
- 多调用场景显示分项 + 总和

**原则 2:任何"批量出 N 张图"场景必须支持双模式**

- 🎯 **独立模式**(N 次 API):每张原生分辨率,质量最高,N× credits
- 💰 **网格模式**(1 次 API + 后端切片):省 ~67%(N=3)~ 96%(N=9~16)credits
- 默认值:N≤2 强制独立;3≤N≤6 默认网格;N≥7 强烈推荐网格(独立时弹 toast 警告)
- 公共组件 [BatchStrategySelector](#3-横切基础设施--batchstrategy-框架) 实现,所有批量场景共用

**原则 3:输入图必预压缩**

- 给 AI 的图先 resize 到 ≤1280px 长边(够它认),不发原图 4096
- Gemini 按 base64 字符长度收费,resize 直接砍 75% input token
- 用户原图不动,只是上传给模型时压缩

### 1.2 Token 优化清单(横切所有 Phase)

| 优化点 | 当前 | 改后 | 收益 | 落点 Phase |
|---|---|---|---|---|
| **Mark 9 个 Pin → 9 张分开 mask 上传(替代合并版)** | 1 张 2048×2048 合并 mask ≈ 1.2MB | 9 张 256×256 局部 mask ≈ 270KB | **input token 省 ~75% + AI 一对一识别精度高** | C |
| **多视图 1 次调用 + 切片** | N× API 调用 | 1× API 出 grid + split-image 切 | **省 67%~96% credits** | D(核心) |
| **prompt 共同前缀只发 1 次** | 9 个 Pin 各自完整 prompt | 共享前缀 + 各 Pin 局部指令 | **省 ~30% input token** | C / D |
| **图片 base64 输入预压缩** | 原图 4K = 5MB | resize 1280 + WebP@85 = 350KB | **省 ~75% input token** | B / C / D |
| **识别结果缓存** | 每次 mark edit 重提交都重跑 LITE | Pin 标过的物体 LITE 结果存 store | **省 1× LITE 调用 / 重提交** | C |
| **BatchAPI 50% 折扣**(用户允许异步等) | 都走实时 API | 用户勾"非紧急" → 走 Batch API | **省 50% credits**(异步 ~30min 返回) | A / D |
| **Snapshots LZ + 增量** | canvas_data 200KB / 次 | LZ 压缩 + JSON Patch | **省 70% 磁盘** | B |
| **图片 WebP / AVIF 持久化** | base64 → png 落盘 | sharp WebP@85 落盘 | **省 70% 磁盘**(成本相关:OSS 流量) | B |

### 1.3 用户感知的"成本透明面板"

UI 上始终可见的小卡片(贴在右下角或状态栏):

```
┌─ 本月用量 ──────────────────┐
│ Pro 计划   8420 / 10000 credits │
│ 本周累计    1340 credits        │
│ 上次操作   Mark 重绘 9 处 / -8 │
│ 预计剩余   12 天                │
│ [详细账单]                      │
└────────────────────────────────┘
```

点击展开 → 显示每次调用的细目(时间 / 操作 / 模式 / token 数 / credits)。

---

## §2 现状盘点(对照 7 大需求)

> 把用户提的 7 条和当前代码对照。**已实现**的不重复造,**有差距**的进 Phase 任务表。

| # | 需求 | 现状(指向真实文件) | 差距 |
|---|---|---|---|
| **1** | 无限画布 | [SmartCanvas.tsx](components/SmartCanvas.tsx) 1939 行,缩放/平移/标记/overlay/text 全有;[WorkflowCanvas.tsx](components/WorkflowCanvas.tsx) 节点画布也有 | 两套画布**割裂**:像素编辑画布 vs 节点工作流画布。需要**画布间互操作**(节点上右键 → 浮窗 SmartCanvas;不切屏即可重绘) |
| **2** | 智能 Mark 多目标批量重绘 | 点选 + 框选 + SAM 已实现;一次最多 10 个 Pin;[handleMarkSubmit](components/SmartCanvas.tsx:587-727) 把所有 Pin 的 mask 合成一张大 mask 单次调 [markEditAction](app/actions/mark-edit.ts) | ❶ **mask 不该合并** —— Gemini 多 inline_data parts 支持 9 张 mask 分开上传,精度更高 token 更少 ❷ 缺**语义级 Mark**(只点裙子选所有裙子) ❸ 缺**Pin 集合保存为命名图层** |
| **3** | 智能快速生成脚本 | 三视图/九视图 ✅;背景移除/换景/扩展/擦除 ✅;OCR 文字分离 ✅ | ❶ **多视图全是 N 次 API,需改 grid 1 次调用切片**(省 67%~96%) ❷ 用户明确要的"元素分离 4K 平铺"还没 ❸ 品牌物料包、社媒九宫格、Camera Rig、文字海报模板 ❹ 任意 N 视图(2/3/4/6/8/9/12/16) |
| **4** | 品牌元素准确上传(各种格式) | LayerTree `accept="image/*"`,只支持位图,存 in-memory(Zustand),无 DB | 缺:① **brand_assets 表**(logo/字体/色卡/纹样/参考图)持久化 ② SVG 矢量识别(不光当 png 用) ③ 字体上传(.ttf/.otf/.woff)+ TextOverlay 挂载 ④ 色卡管理界面 ⑤ AI/PSD 转 PNG 导入 |
| **5** | 数据库合理 + 图片压缩 | base64 → 文件 → DB 存 filename ✅;[db-schema.ts](lib/db-schema.ts) 表设计完整 | 缺:① 图片**二次压缩**(WebP/AVIF + 质量滑块) ② 缩略图分级(thumb / preview / full) ③ snapshots 完整 canvas_data 字符串,**未压缩**(LZ 一压可砍 70%) ④ brand_assets / fonts / palettes / users 都没 |
| **6** | 修移动后 Google 登录 + email/密码注册 + DB 同步 | NextAuth 路由 ✅(本会话刚补);Google 还需 `AUTH_GOOGLE_ID/SECRET`;dev-only credentials provider ✅ | 缺:① **真正的 email + 密码注册流**(目前 dev provider 是无密码 stub) ② **users 表**(目前 JWT-only,无用户档案/头像/订阅状态) ③ **OAuth + 密码并存**(同 email 两种登录方式自动归一) |
| **7** | UI 一致性(字色/UI 不能错位) | PS 编辑区 100% PS 深色 ✅;首页/projects/settings 用 PSPage 包了 var(--ps-bg-canvas) ✅;**登录页**和首页**卡片**色值跟 --ps-* 略偏 | 缺:① 登录页背景从 `#1D1D1D` 改 `var(--ps-bg-app)` ② 卡片从 `#2B2B2B` 统一到 `var(--ps-bg-panel)` ③ design tokens 通过 CSS variable 强约束 ④ 移动端尺寸适配未做 |

---

## §3 横切基础设施 — BatchStrategy 框架

> 这是支撑所有"批量出 N 图"场景的统一引擎。**任何新增的批量场景必须接入,不允许各写一套**。

### 3.1 核心 API

```ts
// lib/batch-strategy.ts (新)

export interface BatchOptions {
  count: number;                              // N (2~16)
  mode?: 'independent' | 'grid' | 'auto';     // 默认 auto
  baseResolution?: number;                    // 网格模式下总图尺寸,默认 4096
  preferQuality?: boolean;                    // true 时即便 N≥7 也默认独立(用户显式高质需求)
}

export interface BatchPlan {
  mode: 'independent' | 'grid';
  layout?: { rows: number; cols: number; cellSize: { w: number; h: number } };
  totalCalls: number;                         // 1 (grid) 或 N (independent)
  estimatedCredits: number;
  estimatedDurationMs: number;
  warnings?: string[];                        // 如 "网格模式单格 < 1024px,质量可能受限"
}

export function planBatch(opts: BatchOptions): BatchPlan;

// Grid 布局算法
export function pickBestGrid(n: number): { rows: number; cols: number };
//   2 → 2×1   3 → 3×1   4 → 2×2   6 → 3×2   8 → 4×2
//   9 → 3×3   12 → 4×3   16 → 4×4   其他 → 找最接近正方形

// Grid 切片
export async function splitGridImage(
  imageDataUri: string,
  rows: number,
  cols: number,
  expectedCount: number,
): Promise<string[]>;
```

### 3.2 网格布局表(完整覆盖任意 N)

| N | rows × cols | 单格分辨率(总图 4K) | 适用场景 |
|---|---|---|---|
| 2 | 2×1 | 2048×4096 | 对比图 / before-after |
| **3** | 3×1 | 1365×4096 | 三视图(正/侧/背) |
| **4** | 2×2 | 2048×2048 | 四视图、四宫格社媒 |
| 5 | 3×2(留白 1) | 1365×2048 | 五连图(罕见) |
| **6** | 3×2 | 1365×2048 | 六视图、六宫格 |
| 7 | 4×2(留白 1) | 1024×2048 | 罕见 |
| **8** | 4×2 | 1024×2048 | 八视角商品图 |
| **9** | 3×3 | 1365×1365 | 九视图、九宫格 IG 主页 |
| 10 | 5×2 / 4×3(留白 2) | 819×2048 / 1024×1365 | 罕见 |
| **12** | 4×3 | 1024×1365 | 十二宫格(年历类) |
| 16 | 4×4 | 1024×1024 | 角色立绘集 |
| 25 | 5×5 | 819×819 | 极端批量(质量警告) |

> 留白格子提示词加 `"empty white space"`,后端切片自动丢弃留白格。

### 3.3 BatchStrategySelector 公共 UI 组件

```tsx
// components/BatchStrategySelector.tsx (新)

<BatchStrategySelector
  count={9}
  modelKey="gemini-image"
  onConfirm={(plan) => onSubmit(plan)}
/>
```

**渲染效果:**

```
┌─ 你要生成 9 张图,选择策略 ──────────────────┐
│                                              │
│ ○ 🎯 独立生成(每张分开调用)                │
│   质量    最高 · 每张原生分辨率              │
│   调用    9× API                             │
│   成本    ≈ 1.206 credits                    │
│   耗时    ~80s                               │
│                                              │
│ ● 💰 网格生成 3×3(一次调用 + 切片)推荐    │
│   质量    略降 · 单格 1365×1365              │
│   调用    1× API                             │
│   成本    ≈ 0.134 credits                    │
│   耗时    ~30s                               │
│   节省    89%                                │
│                                              │
│ ☐ 走 Batch API(再省 50%,但等 ~30min)      │
│                                              │
│ [ 取消 ]                  [ 开始生成 ]       │
└──────────────────────────────────────────────┘
```

### 3.4 接入清单(所有"批量出 N 图"场景)

| 场景 | 文件 | N 范围 |
|---|---|---|
| 多视图(三/九/任意) | [app/actions/multi-view.ts](app/actions/multi-view.ts) | 2~16 |
| Mark 批量重绘 | [app/actions/mark-edit.ts](app/actions/mark-edit.ts) | 1~10 |
| 社媒九宫格 | (新) [lib/scripts/social-9grid.ts](lib/scripts/social-9grid.ts) | 9 |
| 元素分离平铺 | (新) [lib/scripts/element-tile.ts](lib/scripts/element-tile.ts) | 1(只切原图,不调 AI) |
| 品牌物料包 | (新) [lib/scripts/brand-pack.ts](lib/scripts/brand-pack.ts) | 多 sub-task |
| Camera Rig 多角度 | (新) [lib/scripts/camera-rig.ts](lib/scripts/camera-rig.ts) | 6~24 |
| 文字海报模板 | (新) [lib/scripts/poster-template.ts](lib/scripts/poster-template.ts) | 1~9 |
| Logo 变体出图 | (新) [lib/scripts/logo-variants.ts](lib/scripts/logo-variants.ts) | 4(浅/深/反白/单色) |

---

## §4 Phase A · 账号体系完整化

### A.1 · users 表设计 + 迁移

**做什么:** 当前 NextAuth 走 JWT-only,无 user 表,所有 user_id 都是 token.sub。这导致**无法存订阅状态、头像、付费档位、信用余额**。

新增 [lib/db-schema.ts](lib/db-schema.ts):

```ts
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),                  // 同 token.sub
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).default(false),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  // 认证渠道
  providers: text('providers'),                  // JSON: ['google', 'email']
  passwordHash: text('password_hash'),           // bcrypt(12),仅 email 注册时填
  // 订阅 / 信用
  plan: text('plan').default('free'),            // 'free' | 'starter' | 'pro' | 'team'
  creditsBalance: integer('credits_balance').default(100),
  creditsResetAt: integer('credits_reset_at', { mode: 'timestamp' }),
  // 元
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
});
```

**✅ 验收:** drizzle 迁移成功;旧 user_id=NULL 自动归到第一个登录的真实用户。

**工时:** 4h

### A.2 · Email + 密码注册流

**做什么:** 加 [app/register/page.tsx](app/register/page.tsx) + server action `registerWithEmail({ email, password, name })`。

- 密码用 `bcryptjs` hash(cost=12)
- 注册后立即 `signIn('credentials')` 自动登录
- email 唯一约束;同邮箱已存在 → 提示"该邮箱已注册,去登录"
- 弱密码拦截:< 8 位 / 全数字 / 同字符 → 前后端双重校验

[auth.ts](auth.ts) 加生产环境 Credentials provider:

```ts
Credentials({
  id: 'credentials',
  credentials: {
    email: { label: '邮箱', type: 'email' },
    password: { label: '密码', type: 'password' },
  },
  async authorize(creds) {
    const user = await getUserByEmail(String(creds.email));
    if (!user?.passwordHash) return null;
    const ok = await bcrypt.compare(String(creds.password), user.passwordHash);
    if (!ok) return null;
    await touchLastLogin(user.id);
    return { id: user.id, email: user.email, name: user.name };
  },
})
```

**✅ 验收:**
- /register 表单提交 → 成功跳首页(已登录态)
- 错误密码 → 显示"邮箱或密码错误"(不区分,防穷举)
- users 表新增一行,projects.user_id 后续生成项目正确关联

**工时:** 6h

### A.3 · 同 email OAuth + 密码归一

**做什么:** 用户先用 email 注册,再点 Google 登录,如果 Google 邮箱跟本地账号同 → **合并**(把 Google 加到 providers 数组,不新建 user)。

**✅ 验收:** 同邮箱多 provider 登录后,users 表 providers=['email', 'google'],projects 数据归属同一 user.id。

**工时:** 3h

### A.4 · 修 Google OAuth 配置 + README 文档

**做什么:** 当前 .env.local 里 AUTH_GOOGLE_ID / SECRET 是空的。需要:

1. README 加"Google OAuth 配置步骤"(去 console.cloud.google.com,redirect URI = `http://localhost:4603/api/auth/callback/google`)
2. 检测到缺失时,登录页明确提示"Google 登录尚未配置,请使用邮箱登录或参考 README",而不是 500

**✅ 验收:** 用户填好 client id/secret → 重启 → Google 按钮出现并能完成 OAuth。

**工时:** 1h

### A.5 · 用户中心 + 订阅信息 + Credits 面板

**做什么:** [app/account/page.tsx](app/account/page.tsx):

- 头像上传(file → sharp resize 256×256 → WebP → 存 `/data/avatars/{userId}.webp`)
- 修改昵称 / 密码(需输入旧密码)
- 解绑 Google
- **信用余额可视化**(柱状图显示本月每日消耗)
- **完整账单**(每次 AI 调用的 token / credits 细目,可导出 CSV)
- 订阅档位升降级
- 删除账号(7 天宽限期)

**✅ 验收:** 完整可用的账号管理界面,UI 风格跟 PS Shell 一致。

**工时:** 8h(含 Credits 可视化)

**Phase A 小计:** 22h

---

## §5 Phase B · 数据层升级

### B.1 · brand_assets 表(品牌素材中心)

**做什么:** 现状 LayerTree 上传的 logo 只活在 zustand,刷新就没。新增专属表:

```ts
export const brandAssets = sqliteTable('brand_assets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),           // 跨项目共享(brand kit 是 user 级)
  type: text('type').notNull(),                 // 'logo' | 'logo-mark' | 'photo' | 'texture' | 'illustration' | 'reference'
  name: text('name').notNull(),
  format: text('format').notNull(),             // 'png' | 'svg' | 'jpg' | 'webp' | 'ai' | 'psd'
  filename: text('filename').notNull(),
  width: integer('width'),
  height: integer('height'),
  bytes: integer('bytes'),
  // SVG-only:解析出的可编辑 path 列表
  svgData: text('svg_data'),                    // 原始 svg string(<2MB)
  // PSD-only:原文件留存路径,使用时转 PNG
  originalFilename: text('original_filename'),  // 'xxx.psd' 原始保留
  // 元
  tags: text('tags'),                            // JSON: ['圆形', '深色背景', '英文']
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});
```

**✅ 验收:** 用户上传 logo,跨项目可见;选品牌 → 自动加载该用户所有 brand assets。

**工时:** 4h

### B.2 · fonts 表(字体管理)

**做什么:** TextOverlay 当前只能选系统字体。加字体上传:

```ts
export const fonts = sqliteTable('fonts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  family: text('family').notNull(),              // CSS font-family(从 ttf 解析)
  format: text('format').notNull(),              // 'ttf' | 'otf' | 'woff' | 'woff2'
  filename: text('filename').notNull(),
  bytes: integer('bytes'),
  weight: integer('weight').default(400),
  style: text('style').default('normal'),        // 'normal' | 'italic'
  preview: text('preview'),                      // base64 of "永" sample 64x64
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});
```

前端用 `FontFace API` 动态加载到 document。TextOverlay 选项里出现"我的字体"分组。

**安全:** 后端用 `file-type` 嗅探 magic number,非真字体拒绝(防恶意上传 .exe 改后缀)。

**✅ 验收:** 上传 ttf → 文字层下拉里出现 → 应用后画布即时变化。

**工时:** 5h

### B.3 · palettes 表(配色卡)

**做什么:**

```ts
export const palettes = sqliteTable('palettes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  colors: text('colors').notNull(),              // JSON: ['#1D1D1D', '#2680EB', ...]
  source: text('source'),                        // 'manual' | 'extracted-from-image' | 'khroma-style'
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});
```

两种创建方式:
1. **手动** → 5~10 色色板编辑器
2. **从图片提取** → 用 [colorthief](https://github.com/lokesh/color-thief) 自动取主色

**✅ 验收:** 配色卡持久化,在 BrandValidator 里作为"品牌色合规"判据。

**工时:** 4h

### B.4 · 图片压缩管线(最高优先级)⭐

**做什么:** 现状写盘是 base64 → file,**没有二次压缩**,4096×4096 PNG 动辄 8~12MB。

新增 [lib/image-pipeline.ts](lib/image-pipeline.ts):

```ts
export async function persistImage(dataUri: string, opts: {
  format?: 'webp' | 'avif' | 'jpeg' | 'png';   // 默认 webp
  quality?: number;                              // 默认 85
  maxDimension?: number;                         // 默认 4096(超过等比缩)
  generateThumbnail?: boolean;                   // 默认 true,顺带产 256px webp
  generatePreview?: boolean;                     // 默认 true,顺带产 1024px webp(用于 input-to-AI)
}): Promise<{
  filename: string;
  thumbnailFilename?: string;
  previewFilename?: string;
  bytes: number;
  width: number;
  height: number;
}>
```

服务器侧用 `sharp`:
- WebP@85 比 PNG 小 70%,视觉无损
- AVIF@70 再小 30%(老 Safari 需要 fallback)
- 同时落 256px 缩略图 + 1024px 预览图(给 AI 输入用,直接砍 input token 75%)

读取侧 `/api/images/[filename]` 透出原图,新增:
- `/api/images/[filename]?size=thumb` → 256px webp(列表用)
- `/api/images/[filename]?size=preview` → 1024px webp(AI 输入用,**§1 原则 3 强制**)

**✅ 验收:**
- 同张 4K Nano Banana 输出:压缩前 ~10MB → 压缩后 ~1.2MB(WebP@85)
- 项目缩略图列表加载时间 < 500ms(此前因为读全图 ~3s)
- AI 重提交时使用 preview 而非原图,input token 实测 -75%

**工时:** 7h

### B.5 · snapshots 增量化 + LZ 压缩

**做什么:** 当前 snapshots.canvas_data 存完整画布序列化,大项目一次快照可能 200KB+。

改:
1. canvas_data 用 [lz-string](https://github.com/pieroxy/lz-string) 压缩,平均砍 70%
2. 增量字段:`base_snapshot_id` + `delta_jsonpatch`(用 [fast-json-patch](https://github.com/Starcounter-Jack/JSON-Patch))。每 10 次快照一次全量,中间存 diff。

**✅ 验收:** 同样 50 次快照,旧版 ~10MB,新版 < 2MB。

**工时:** 5h

### B.6 · drizzle migrations 标准化

**做什么:** 当前 [db-sqlite.ts:132](lib/db-sqlite.ts:132) 有手写 ALTER TABLE 兼容逻辑,易错。

改用 drizzle-kit 标准迁移:`npm run db:generate` → 写到 `migrations/` → 启动跑 `migrate()`。

**✅ 验收:** 删 .sqlite → 重启 → 所有表按预期创建,无报错;改 schema 加字段 `db:generate` 出新文件,启动自动执行。

**工时:** 3h

### B.7 · usage_records 升级:精细化 token 记账

**做什么:** 当前 [usage_records](lib/db-schema.ts) 只记 action / model / image_size。需要扩到:

```ts
export const usageRecords = sqliteTable('usage_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),            // 加 user 维度
  projectId: integer('project_id'),
  action: text('action').notNull(),              // 'generate' | 'mark-edit' | 'multi-view' | ...
  // 新增:模式 + token 细目
  batchMode: text('batch_mode'),                 // 'independent' | 'grid' | null
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  thinkingTokens: integer('thinking_tokens'),    // Gemini 3 Pro Image 特有
  imageBytesIn: integer('image_bytes_in'),       // 输入图总字节
  imageBytesOut: integer('image_bytes_out'),     // 输出图总字节
  // 钱
  creditsCharged: real('credits_charged'),
  // 元
  durationMs: integer('duration_ms'),
  succeeded: integer('succeeded', { mode: 'boolean' }),
  errorCode: text('error_code'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});
```

**✅ 验收:** 账号中心账单页能看到每条调用的精确 token / credits / 模式;CSV 导出可用。

**工时:** 4h

**Phase B 小计:** 32h

---

## §6 Phase C · 智能 Mark v2(批量重绘 token 优化)

### C.1 · Mask 改成多 inline_data parts(替代合并版)⭐

**做什么:** 把 [mark-edit.ts](app/actions/mark-edit.ts) 从"合并 1 张大 mask"改成"9 张分开 mask + 局部裁切 + 256×256":

```ts
// 改后的 parts 结构
parts = [
  { inline_data: 原图(预压缩到 1280px WebP) },
  { text: `共 ${N} 个区域,按以下指令重绘:` },
  // 每个 Pin 一组 (mask + text)
  { inline_data: { mime_type: 'image/webp', data: pin1.localMaskBase64 } },
  { text: `区域 1 (位于全图归一化坐标 [${rx1.toFixed(3)},${ry1.toFixed(3)},${rx2.toFixed(3)},${ry2.toFixed(3)}]):${pin1.instruction}` },
  { inline_data: { mime_type: 'image/webp', data: pin2.localMaskBase64 } },
  { text: `区域 2 (...):${pin2.instruction}` },
  // ... 共 N 组
];
```

实现细节:
- **每个 Pin 的 mask 只裁该区域 +20% 边距,resize 到 256×256**(不是整图大 mask)
- 归一化坐标用文本告诉 AI 这块 mask 对应原图哪个位置(精度高)
- 共同 prompt 前缀(图描述、品牌 tone、风格)只在最前面发一次

**省 token 实测预估:**
- 合并版:1 张 2048×2048 mask ≈ 1.2MB base64
- 分开版:9 张 256×256 mask ≈ 9 × 30KB = 270KB base64
- **input token 省 ~75%** + **AI 一对一识别精度高**

**✅ 验收:**
- tsc / vitest 全过
- 实测对比:同样 9 个 Pin,新版 input token 比旧版降 ≥70%(从 usage_records 读)
- 精度对比:9 处指令各自独立的场景(每处不同颜色/不同物体),新版正确率 > 旧版

**工时:** 5h

### C.2 · 语义级 Mark(只点裙子选所有裙子)⭐

**做什么:** 当前 SAM Worker 只对单点输出 mask。改:

1. 用户点击 → LITE 识别"这是裙子"(已有 [identifyObjectAction](app/actions/identify-object.ts))
2. **新增:** 弹"是否选中全图所有裙子?"按钮
3. 点了 → 调 LITE 让它返回全图所有裙子的 box2d 列表
4. 对每个 box2d 跑 SAM Worker → 多个 mask 合一

**✅ 验收:** 全身照点上衣 → 同时选中所有上衣区域 → 提交"改成红色" → 所有上衣同时变红。

**Token 成本:** +1 次 LITE 调用(便宜,< $0.001),省后续多个 Pin 的标记功夫和重复 SAM 调用。

**工时:** 8h

### C.3 · 识别结果缓存(省重复 LITE)

**做什么:** Pin 标过的物体 LITE 识别结果存 [store.ts](lib/store.ts):

```ts
// 给 MarkPin 加字段
identifiedObject: {
  ...,
  cachedAt: number;         // 时间戳,用于失效
  imageHash: string;        // 锚定到具体图,图变了缓存失效
}
```

改 instruction 重提交时,跳过 LITE,直接复用 cached identification。

**✅ 验收:** 同一张图改 instruction 重提交 → LITE 调用次数 = 0(usage_records 验证)。

**工时:** 3h

### C.4 · Mark 集合保存为命名图层

**做什么:** 用户辛苦标 9 个 Pin,关掉项目就没了。改:Pin 集合可保存为 `mark_layer`(类似 PS"选区→存储为通道"):

```ts
export const markLayers = sqliteTable('mark_layers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  imageId: integer('image_id').notNull(),       // 锚定到具体某张图
  name: text('name').notNull(),                  // '主体'、'背景'、'文字区'
  pinsJson: text('pins_json').notNull(),         // 完整 Pin 数组的 JSON
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});
```

**✅ 验收:** 标 9 个 → 存为"主体" → 切别图回来 → 点"主体" → Pin 全部恢复。

**工时:** 4h

### C.5 · BatchStrategySelector 接入 Mark 编辑

**做什么:** Mark 提交前弹 [§3.3 BatchStrategySelector](#33-batchstrategyselector-公共-ui-组件):

- 🎯 **独立模式(每 Pin 单独调一次 markEditAction)**:精度最高,失败可单 Pin 重试,N× credits
- 💰 **批量模式(C.1 多 inline_data parts)**:1× API,省 ~75%,推荐
- 用户选"独立"时显示警告:"这将多花 N× credits"

**✅ 验收:** 选独立模式时,9 个 Pin 串行 9 次调用,UI 进度条逐 Pin 推进,失败 Pin 红框显示重试按钮。

**工时:** 5h

**Phase C 小计:** 25h

---

## §7 Phase D · 智能脚本库 + Grid 引擎

### D.0 · 脚本框架 + 注册中心(基础设施)

**做什么:** [lib/scripts/index.ts](lib/scripts/index.ts):

```ts
export interface SmartScript {
  id: string;
  name: string;
  category: 'multi-view' | 'product' | 'social' | 'brand' | 'utility';
  description: string;
  inputSpec: ScriptInputSpec;             // 需要什么输入(图/文字/参数)
  estimatedCredits: (input: any) => number;
  supportsBatchModes: boolean;            // 是否走 §3 BatchStrategySelector
  run(input: any, ctx: ScriptContext): AsyncGenerator<ScriptProgress>;  // 流式
}
```

每个脚本独立模块,统一注册到 `SCRIPT_REGISTRY`。

**✅ 验收:** 所有脚本能自动列出来 + 估算 credits + 接入 BatchStrategy。

**工时:** 5h

### D.1 · 多视图改造:Grid 引擎接入(任意 N)⭐

**做什么:** [multi-view.ts](app/actions/multi-view.ts) 当前是 N 次 API。改成走 §3 BatchStrategy:

```ts
// 改后流程
async function multiViewAction({ imageData, count, mode }) {
  const plan = planBatch({ count, mode });

  if (plan.mode === 'grid') {
    // 1 次调用让 AI 出 grid 大图
    const gridPrompt = buildGridPrompt({
      sourceImage: imageData,
      angles: pickAnglesForCount(count),  // 4 个 → 正/侧/背/俯;6 个 → +左 45°/右 45°
      layout: plan.layout,                 // {rows, cols}
    });
    const result = await generateImageAction({ prompt: gridPrompt, referenceImages: [imageData] });
    if (!result.imageData) return { success: false };
    // 切片
    const slices = await splitGridImage(result.imageData, plan.layout!.rows, plan.layout!.cols, count);
    return { success: true, views: slices.map((data, i) => ({ angle: angles[i], imageData: data })) };
  }

  // independent 走原来的 Promise.allSettled
  ...
}
```

**支持的 N 取值:** 2 / 3 / 4 / 6 / 8 / 9 / 12 / 16(详见 §3.2 表)

**✅ 验收:**
- 选 9 视图 + 网格模式 → 1 次 API,30s 内得到 9 张视图
- 切片质量:每张分辨率 ≥ 1024×1024,无网格线残留(prompt 强调 "no borders, no grid lines")
- credits 实测 ≤ 旧版 1/8

**工时:** 8h

### D.2 · 「元素分离 + 4K 白底平铺」(用户明确要求)⭐

**做什么:** 输入一张图,流程:
1. LITE 识别图中所有显著物体(已有 [identify-object.ts](app/actions/identify-object.ts),改返回多个物体)
2. 对每个物体跑 SAM 分割 → 抠图 → 透明 png
3. 在 4096×4096 白底画布上自动布局(bin packing,大物体优先)
4. 输出一张 4K png

**Token 成本:** 1× LITE(识别) + N× SAM(本地浏览器 Worker,免费) + 0× 生成 API。**几乎不花钱**,只调一次便宜的 LITE。

**✅ 验收:** 上传一张室内照 → 5s 内输出 4K 平铺图,有家具/装饰 6+ 件分离平铺。

**工时:** 8h

### D.3 · 「品牌物料包」(LOVART 都没做透的产线封装)⭐⭐

**做什么:** 输入 Logo + 一张产品图 + 一段标语,一次输出完整 VI:

| 物料 | 数量 | 实现方式 | 大约 credits |
|---|---|---|---|
| Logo 应用变体(浅底/深底/反白/单色) | 4 | Grid 2×2 一次出 | 0.05 |
| 主视觉海报(横/竖/方) | 3 | Grid 3×1 一次出 | 0.05 |
| 商品多视角(沿 Camera Rig) | 6 | Grid 3×2 一次出 | 0.07 |
| 社媒九宫格 | 9 | Grid 3×3 一次出 | 0.13 |
| 短视频转盘(15s mp4) | 1 | Camera Rig 6 帧 → 拼帧 → ffmpeg 转 mp4 | 0.07 |
| 名片 + 信纸 | 2 | Grid 2×1 一次出 | 0.03 |
| **总计** | 25 | **6 次 API 调用** | ≈ 0.40 credits |

> 对比 LOVART 同样产出至少 25 次 API 调用 ≈ 1.5 credits,SUPERART **省 73%**。

最终打包 zip 下载,UI 显示进度 + 中途可取消。

**✅ 验收:** 端到端 < 3 分钟,所有产物风格一致(Logo 在每张里都正确出现,色卡符合)。

**工时:** 15h(核心卖点,下血本)

### D.4 · 「电商 Camera Rig」(多视角产线)

**做什么:** 把现有三/九视图升级成"Camera Rig":
- 预设 Rig:正面 / 45° / 90° / 俯视 / 仰视 / 360° 转盘 / Polaroid 拍立得
- 用户可自定义 Rig(angle 列表 + lighting + bg)
- 输出可直接进电商主图模板
- **走 §3 BatchStrategy**,默认 grid 模式

**✅ 验收:** 选 Rig "电商主图标准 6 视" → 跑完得到 6 张同尺寸同风格图,自动打 Logo 水印。

**工时:** 6h

### D.5 · 「文字海报模板」

**做什么:** 输入文字 + 主题(节日/营销/公告)→ 直出可编辑文字海报(不是糊一张 png,而是 TextOverlay + 背景图分层)。

模板库:春节 / 中秋 / 双 11 / 招聘 / 新品发布(中英文各一套)。

**✅ 验收:** 选模板 + 填字 → 30s 内得到 9:16 海报,文字层可继续编辑。

**工时:** 6h

### D.6 · 「社媒九宫格」

**做什么:** 输入主题图 + 文案 9 条 → 输出 9 张 1:1 图,排成 Instagram 主页能拼成完整画面。**Grid 模式必选**(单格分辨率 1365×1365 已足够 IG 显示)。

**✅ 验收:** 9 张拼起来视觉连贯(色调 / 元素延续),不是 9 张独立图。

**工时:** 5h

### D.7 · Logo 变体出图

**做什么:** 输入 Logo → 输出 4 种应用场景:浅底 / 深底 / 反白 / 单色。Grid 2×2 一次出。

**✅ 验收:** 4 种变体一次调用得到,各 1024×1024。

**工时:** 3h

**Phase D 小计:** 56h

---

## §8 Phase E · 品牌素材管理

### E.1 · SVG 矢量识别(不当 png 用)

**做什么:** 上传 SVG → 解析成 path 列表 → 在画布上保留矢量(放大不糊)→ 支持改填充色 / 描边。

技术:[svg.js](https://svgjs.dev/) 解析 + 渲染。

**✅ 验收:** Logo SVG 在画布上放大 5× 仍清晰,改主色 → 立即应用。

**工时:** 6h

### E.2 · 字体导入(.ttf/.otf/.woff)

**做什么:** 见 [B.2](#b2--fonts-表字体管理),前端用 `FontFace API` 动态加载。

**✅ 验收:** 上传 ttf → 立即在 TextOverlay 字体下拉里出现 → 应用后画布即时切换。

**工时:** 已计入 B.2

### E.3 · AI / PSD 导入

**做什么:**
- AI 文件本质是 PDF → 用 [pdfjs](https://mozilla.github.io/pdf.js/) 解析第一页
- PSD 用 [psd.js](https://github.com/meltingice/psd.js) 解析图层 → 拍平成 PNG
- 同时**保留原 AI/PSD 文件**给用户后续下载(brand_assets.originalFilename 字段)

**✅ 验收:** 上传 ai/psd → 自动转 png 进画布,UI 提示"已转换为位图,原矢量保留在素材库"。

**工时:** 5h

### E.4 · 色卡管理界面

**做什么:** 见 [B.3](#b3--palettes-表配色卡)。UI 在 [PSBrandPanel](components/ps/PSBrandPanel.tsx) 里加"配色卡"分组。

**✅ 验收:** 创建/删除/应用色卡到当前画布。

**工时:** 已计入 B.3

### E.5 · Brand Kit 一键沿用

**做什么:** 用户在生成时勾选"应用品牌 Kit",所有后续生成自动:
- prompt 后追加品牌 tone(从 [updateProjectToneMd](app/actions/db-actions.ts) 取)
- 加 logo overlay 在右下
- 强制配色卡范围
- 字体优先用 Brand 字体

**✅ 验收:** 同一 prompt,Brand Kit on / off 出图差异明显(on 后的 logo 和色调一致)。

**工时:** 5h

**Phase E 小计:** 21h(其中 ~10h 已被 B 复用)

---

## §9 Phase F · UI 全面收口

### F.1 · 登录 / 注册页对齐 PS Tokens

**做什么:** [app/login/page.tsx](app/login/page.tsx) 当前用硬编码色 `#1D1D1D / #2B2B2B / #3A3A3A`,改成 `var(--ps-bg-app) / var(--ps-bg-panel) / var(--ps-bg-tool-hover)`。新增的 [/register](app/register/page.tsx) 同步用同一套。

**✅ 验收:** 登录/注册页跟其他页面切换无视觉跳跃,色值打开 devtools 全是 PS variable。

**工时:** 3h

### F.2 · Design Tokens 强约束(消除内联硬编码色)

**做什么:** 全代码库 grep `#[0-9a-fA-F]{3,6}` 跨文件统一替换成 var。在 [eslint.config.mjs](eslint.config.mjs) 加规则禁止 inline color 字符串(允许 white list:black 描边、white 反白)。

**✅ 验收:** ESLint 报告组件文件里 hex color 出现 < 5 处(描边/反白可以)。

**工时:** 4h

### F.3 · 移动端响应式(>= 768px 完整,< 768 降级)

**做什么:** SmartCanvas 这种 1939 行画布编辑器,**移动端不做完整体验**(LOVART / Recraft 也都不做)。改成:< 768px 时显示"请用桌面端访问 superart.app"+ 一个降级版的"项目列表 + 简单 chat",首页和 /projects 列表保留响应式。

**✅ 验收:** iPhone 14 Safari 打开 → 不会布局崩,关键页面可读。

**工时:** 4h

### F.4 · 国际化(i18n 框架就位,文案先 zh-CN)

**做什么:** 装 [next-intl](https://next-intl-docs.vercel.app/),把所有硬编码中文抽到 `messages/zh-CN.json`。先只做中文,但**框架到位**,后续加 en / ja 不用改业务代码。

**✅ 验收:** 切换 locale=en → 不报错,文案显示 fallback 中文。

**工时:** 6h

### F.5 · 成本透明面板(§1.3)实装

**做什么:** [components/ps/PSCreditMeter.tsx](components/ps/PSCreditMeter.tsx) 新组件:

- 状态栏右下贴一个 mini meter(余额 + 本周用量 mini bar)
- 点击展开浮层 → 完整账单(usage_records 数据)
- 接近上限 → 状态栏显黄;超限 → 显红 + 弹"需充值"

**✅ 验收:** 任何 AI 调用后,credits 数字实时更新;用户能在 1 秒内看到"刚才那一下花了多少"。

**工时:** 5h

### F.6 · 画布间互操作(SmartCanvas ↔ WorkflowCanvas)

**做什么:** 用户提的"两套画布割裂"的解法。

- 在 WorkflowCanvas 节点上**右键 → "在浮窗中编辑"** → 弹 modal 大小的 mini SmartCanvas
- 编辑 + 提交 → 关浮窗 + WorkflowCanvas 自动添加新子节点
- 浮窗保留所有 Mark / Overlay 能力(简化版,但核心功能全)

**✅ 验收:** 不再需要切 stage='node-edit' 整屏切换,常用编辑能在节点画布内浮窗完成。

**工时:** 8h

**Phase F 小计:** 30h

---

## §10 数据库总图(目标 schema)

```
users (新, A.1)
  ├─ projects (已有,user_id 关联)
  │    ├─ images (已有)
  │    ├─ messages (已有)
  │    ├─ memories (已有)
  │    ├─ snapshots (已有,B.5 加压缩)
  │    ├─ usage_records (已有,B.7 升级 token 细目)
  │    ├─ brand_rules (已有)
  │    └─ mark_layers (新, C.4)
  ├─ brand_assets (新, B.1) - 跨项目共享
  ├─ fonts (新, B.2)
  └─ palettes (新, B.3)
```

迁移路径:`drizzle-kit generate` 出 migration 文件,启动时跑 `migrate()`(B.6)。

---

## §11 实施路线(分迭代周)

| 周 | Phase 子集 | 关键里程碑 | 工时 |
|---|---|---|---|
| **W1** | A.1~A.4 + B.4 + B.7 + C.1 + F.1 | 用户能用 email 注册登录;图片压缩管线上线;**Mark 9 张 mask 分开上传上线**;登录页 UI 收口 | 27h |
| **W2** | A.5 + B.1~B.3 + B.5~B.6 + F.5 | 账号中心 + 数据层全部表 + snapshots 优化 + Credits 面板 | 30h |
| **W3** | C.2~C.5 + E.1 + E.5 | 语义级 Mark + Mark 命名图层 + SVG + Brand Kit 沿用 | 25h |
| **W4** | D.0 + D.1 + D.2 + D.3 | **Grid 引擎核心 + 任意 N 视图 + 元素平铺 + 品牌物料包** | 36h |
| **W5** | D.4~D.7 + E.3 + F.2 + F.6 | Camera Rig + 文字海报 + 九宫格 + Logo 变体 + AI/PSD 导入 + 画布互操作 + tokens 强约束 | 36h |
| **W6**(buffer) | F.3~F.4 + 全量 QA + 实测 token 数据回填 | 移动端 + i18n + 一轮全面回归 + Token 优化实测对比写入文档 | 22h |

**总工时:** ≈ 176h(单人 dev,4~6 周;两人并行可压缩到 3~4 周)

---

## §12 验收矩阵

每条验收都要有:

- ✅ tsc 0 error
- ✅ vitest 全过
- ✅ next build 成功
- ✅ 截图证据存 [verifications/](verifications/) 下,文件名 = `<phase>-<task>-<时间戳>.png`
- ✅ Phase 里的功能跑通端到端用例
- ✅ **Token 优化实测**:每个 §1.2 表格里的优化点上线后,从 usage_records 抽样 100 条调用,对比新旧 token 差距,写到 `verifications/TOKEN-METRICS.md`

---

## §13 不做 / 暂缓清单(避免 scope creep)

- ❌ 视频生成(LOVART 集成 Kling 是因为它有融资。SUPERART 只调图,短视频在 D.3 里只通过 ffmpeg 拼帧)
- ❌ 3D 渲染(Phase G+ 才考虑)
- ❌ 团队协作 / 多人编辑(Phase H+,需要 server-side state 重构)
- ❌ 移动端 native app(走 PWA 即可)
- ❌ 自训练模型 SaaS(Adobe Firefly Custom Models 那套要搭训练 infra,先用 LoRA 调用第三方)
- ❌ Plugin 市场(Phase I+)
- ❌ 实时协作光标(WebRTC 太重)

---

## §14 风险登记

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| Grid 模式下 AI 不严格按 prompt 切等分,留白 / 错位 | 中 | D.1 / D.6 质量打折 | prompt 工程模板化,加"strict equal grid, no borders" 强约束;后端切片时容忍 ±5% 偏差;切完做边缘检测,严重错位降级到 independent 模式重试 |
| sharp 在某些 macOS 旧版本 install 失败 | 中 | B.4 卡住 | 备用方案:用 `@squoosh/lib` 纯 JS 压缩 |
| LOVART 出 SDK 直接被超越 | 低 | 整盘抄 | 关注公开消息,差异化点要持续投入 |
| 字体上传被恶意用户传 .exe 改后缀 | 中 | 安全 | 后端用 `file-type` 嗅探 magic number |
| 数据库不断膨胀,sqlite 锁竞争 | 中 | 大用户卡顿 | snapshots 压缩 + 旧图自动归档到 cold 表 |
| Google OAuth 配置复杂,用户卡注册 | 高 | 增长漏斗 | A.2 email 注册作 default,Google 当增强 |
| Gemini 多 inline_data parts 在 9 张 mask 时返回质量不稳 | 中 | C.1 退化为合并版 | 上线前 A/B 实测 100 张图,失败率 > 5% 时回退 |
| Batch API(50% 折扣)用户接受度低(等 30 min) | 中 | A.5 卖点弱 | 默认实时,Batch 当作"非紧急批量"的 opt-in 选项,不强推 |

---

## §15 修订记录

- **2026-04-26 08:00 · v2.0(本版)** — 在 v1.0 已完成"恢复+收尾"的基础上重写。基于:① 用户提出的 7 大方向 ② LOVART/Recraft/Firefly/TapNow 等竞品调研 ③ Gemini API multi-image input + 3×3 Grid 技巧的最佳实践联网验证 ④ 现有代码完整盘点。**核心提升:Token 经济性 + 成本透明 提到设计原则级,所有 Phase 强制接入 §3 BatchStrategy 框架,任意 N 张批量出图都支持 grid 切片,实测预估 67%~96% credits 节省**。
- 2026-04-25 23:55 · v1.0 — 创建,聚焦从硬盘事故恢复 + 21 条原始提示词收尾。已完成,封存为 [PRD.md](PRD.md)。

---

> **下一步:** 等用户确认 Phase 优先级(默认按 W1~W6 走) / 工时预算 / 是否有需要砍掉或调整的任务,然后从 W1 开始动工。
> **优先开工建议:** W1 的 5 件事(account 系统 + 图片压缩 + Mark 多 mask + 登录页 UI)单周即可见效——用户能注册登录、磁盘占用立降 70%、Mark 重绘 token 立降 75%、登录页颜色统一。立竿见影。
