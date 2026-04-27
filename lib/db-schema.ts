// ============================================
// DIGIREPUB SUPERART — Drizzle ORM Schema (SQLite)
// ============================================

import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// ─── 用户表 (M1.1) ────────────────────────
// id 与 next-auth token.sub 一致：
//   - email 注册：自生成 'user_<nanoid>'
//   - Google OAuth：providerAccountId
//   - dev provider：'dev_<email>'
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  // 认证渠道,JSON array: ['email'] | ['google'] | ['email', 'google']
  providers: text('providers').notNull().default('[]'),
  // bcrypt(12) hash,仅 email 注册时填;Google-only 用户为 null
  passwordHash: text('password_hash'),
  // 订阅 / 信用
  plan: text('plan').notNull().default('free'),  // 'free' | 'starter' | 'pro' | 'team'
  creditsBalance: integer('credits_balance').notNull().default(100),
  creditsResetAt: text('credits_reset_at'),
  // 元
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  lastLoginAt: text('last_login_at'),
});

// ─── 项目表 ─────────────────────────────────
export const projects = sqliteTable('projects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // 所有者（next-auth user.id == token.sub）。旧数据 user_id=NULL，迁移时归入第一个登录用户或保留为 legacy。
  userId: text('user_id'),
  title: text('title').notNull().default('未命名项目'),
  thumbnail: text('thumbnail'),
  toneMd: text('tone_md'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── 图片表（存文件路径，不存 base64）──────────
export const images = sqliteTable('images', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  prompt: text('prompt').notNull().default(''),
  // 存文件名如 "a1b2c3d4.png"，不再存 base64
  filename: text('filename').notNull(),
  width: integer('width').notNull().default(1024),
  height: integer('height').notNull().default(1024),
  aspectRatio: text('aspect_ratio').notNull().default('1:1'),
  parentId: integer('parent_id'),
  extraData: text('extra_data'),
  estimatedBytes: integer('estimated_bytes'),
  createdAt: text('created_at').notNull(),
});

// ─── 聊天记录 ───────────────────────────────
export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  role: text('role').notNull(), // 'user' | 'assistant' | 'system'
  content: text('content').notNull(),
  images: text('images'), // JSON array of image paths
  agentSteps: text('agent_steps'), // JSON array
  createdAt: text('created_at').notNull(),
});

// ─── AI 记忆 ────────────────────────────────
export const memories = sqliteTable('memories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  category: text('category').notNull(), // 'preference' | 'style' | 'context' | 'edit_history' | 'instruction'
  key: text('key').notNull(),
  content: text('content').notNull(),
  importance: integer('importance').notNull().default(5),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── 用量记录 (M2.6: 升级 token 细目) ───────
export const usageRecords = sqliteTable('usage_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id'),                          // 新增,允许 NULL 兼容旧数据
  projectId: integer('project_id').notNull(),
  action: text('action').notNull(),                  // 'generate' | 'inpaint' | 'mark_edit' | 'multi-view' | ...
  model: text('model').notNull(),
  imageSize: text('image_size').notNull(),
  aspectRatio: text('aspect_ratio').notNull(),
  costUsd: real('cost_usd').notNull(),
  // M2.6 新增:细目
  batchMode: text('batch_mode'),                     // 'independent' | 'grid' | null
  batchCount: integer('batch_count'),                // 一次出几张(grid 1×N 或 independent N×1)
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  thinkingTokens: integer('thinking_tokens'),
  imageBytesIn: integer('image_bytes_in'),
  imageBytesOut: integer('image_bytes_out'),
  creditsCharged: real('credits_charged'),
  durationMs: integer('duration_ms'),
  succeeded: integer('succeeded', { mode: 'boolean' }),
  errorCode: text('error_code'),
  createdAt: text('created_at').notNull(),
});

// ─── 品牌规则 ───────────────────────────────
export const brandRules = sqliteTable('brand_rules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'color' | 'font' | 'logo' | 'composition' | 'custom'
  severity: text('severity').notNull(), // 'error' | 'warning'
  config: text('config').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── 版本快照 ───────────────────────────────
export const snapshots = sqliteTable('snapshots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  label: text('label').notNull(),
  thumbnail: text('thumbnail').notNull(),
  canvasData: text('canvas_data').notNull(),
  createdAt: text('created_at').notNull(),
});

// ─── 品牌素材 (M2.5,user 级跨项目共享) ──────
export const brandAssets = sqliteTable('brand_assets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  // 'logo' | 'logo-mark' | 'photo' | 'texture' | 'illustration' | 'reference'
  type: text('type').notNull(),
  name: text('name').notNull(),
  // 'png' | 'svg' | 'jpg' | 'webp' | 'ai' | 'psd'
  format: text('format').notNull(),
  filename: text('filename').notNull(),
  width: integer('width'),
  height: integer('height'),
  bytes: integer('bytes'),
  // SVG-only:解析出的可编辑 path
  svgData: text('svg_data'),
  // PSD/AI-only:原文件留存
  originalFilename: text('original_filename'),
  // JSON: ['圆形', '深色背景', '英文']
  tags: text('tags'),
  createdAt: text('created_at').notNull(),
});

// ─── 字体 (M2.5,user 级) ────────────────────
export const fonts = sqliteTable('fonts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  family: text('family').notNull(),         // CSS font-family,从 ttf 解析
  format: text('format').notNull(),         // 'ttf' | 'otf' | 'woff' | 'woff2'
  filename: text('filename').notNull(),
  bytes: integer('bytes'),
  weight: integer('weight').notNull().default(400),
  style: text('style').notNull().default('normal'),  // 'normal' | 'italic'
  preview: text('preview'),                  // base64 of "永" 64x64 sample
  createdAt: text('created_at').notNull(),
});

// ─── 配色卡 (M2.5,user 级) ──────────────────
export const palettes = sqliteTable('palettes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  colors: text('colors').notNull(),          // JSON: ['#1D1D1D', '#2680EB', ...]
  // 'manual' | 'extracted-from-image' | 'khroma-style'
  source: text('source'),
  createdAt: text('created_at').notNull(),
});

// ─── Mark 命名图层 (M2.5,project 级,锚定到具体 image) ─
export const markLayers = sqliteTable('mark_layers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  imageId: integer('image_id').notNull(),
  name: text('name').notNull(),
  pinsJson: text('pins_json').notNull(),     // 完整 MarkPin[] 序列化
  createdAt: text('created_at').notNull(),
});

// ─── 批量任务 ───────────────────────────────
export const batchTasks = sqliteTable('batch_tasks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  sourceImageData: text('source_image_data').notNull(),
  targetSizes: text('target_sizes').notNull(),
  status: text('status').notNull().default('pending'),
  results: text('results').notNull().default('[]'),
  createdAt: text('created_at').notNull(),
  completedAt: text('completed_at'),
});