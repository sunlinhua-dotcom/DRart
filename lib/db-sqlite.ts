// ============================================
// DIGIREPUB SUPERART — SQLite 连接 (better-sqlite3 + Drizzle)
// ============================================

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './db-schema';
import path from 'path';
import fs from 'fs';

// 数据目录
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'superart.db');

// 确保 data 目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 创建连接（单例）
const sqlite = new Database(DB_PATH);

// 性能优化
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('busy_timeout = 5000');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
export { schema };

// ─── 初始化表（如果不存在则创建）──────────────
export function initDatabase(): void {
  sqlite.exec(`
    -- M1.1: 用户表（next-auth token.sub 作为 id）
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      email_verified INTEGER NOT NULL DEFAULT 0,
      name TEXT,
      avatar_url TEXT,
      providers TEXT NOT NULL DEFAULT '[]',
      password_hash TEXT,
      plan TEXT NOT NULL DEFAULT 'free',
      credits_balance INTEGER NOT NULL DEFAULT 100,
      credits_reset_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      title TEXT NOT NULL DEFAULT '未命名项目',
      thumbnail TEXT,
      tone_md TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL,
      width INTEGER NOT NULL DEFAULT 1024,
      height INTEGER NOT NULL DEFAULT 1024,
      aspect_ratio TEXT NOT NULL DEFAULT '1:1',
      parent_id INTEGER,
      extra_data TEXT,
      estimated_bytes INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      images TEXT,
      agent_steps TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      key TEXT NOT NULL,
      content TEXT NOT NULL,
      importance INTEGER NOT NULL DEFAULT 5,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS usage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      project_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      model TEXT NOT NULL,
      image_size TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL,
      cost_usd REAL NOT NULL,
      batch_mode TEXT,
      batch_count INTEGER,
      input_tokens INTEGER,
      output_tokens INTEGER,
      thinking_tokens INTEGER,
      image_bytes_in INTEGER,
      image_bytes_out INTEGER,
      credits_charged REAL,
      duration_ms INTEGER,
      succeeded INTEGER,
      error_code TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brand_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      config TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      thumbnail TEXT NOT NULL,
      canvas_data TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- M2.5: 品牌素材(user 级,跨项目共享)
    CREATE TABLE IF NOT EXISTS brand_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      format TEXT NOT NULL,
      filename TEXT NOT NULL,
      width INTEGER,
      height INTEGER,
      bytes INTEGER,
      svg_data TEXT,
      original_filename TEXT,
      tags TEXT,
      created_at TEXT NOT NULL
    );

    -- M2.5: 字体(user 级)
    CREATE TABLE IF NOT EXISTS fonts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      family TEXT NOT NULL,
      format TEXT NOT NULL,
      filename TEXT NOT NULL,
      bytes INTEGER,
      weight INTEGER NOT NULL DEFAULT 400,
      style TEXT NOT NULL DEFAULT 'normal',
      preview TEXT,
      created_at TEXT NOT NULL
    );

    -- M2.5: 配色卡(user 级)
    CREATE TABLE IF NOT EXISTS palettes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      colors TEXT NOT NULL,
      source TEXT,
      created_at TEXT NOT NULL
    );

    -- M2.5: Mark 命名图层(project 级,锚定 image)
    CREATE TABLE IF NOT EXISTS mark_layers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      image_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      pins_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      source_image_data TEXT NOT NULL,
      target_sizes TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      results TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    -- 索引
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_images_project ON images(project_id);
    CREATE INDEX IF NOT EXISTS idx_messages_project ON messages(project_id);
    CREATE INDEX IF NOT EXISTS idx_memories_project ON memories(project_id);
    CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(project_id, category);
    CREATE INDEX IF NOT EXISTS idx_usage_project ON usage_records(project_id);
    CREATE INDEX IF NOT EXISTS idx_brand_rules_project ON brand_rules(project_id);
    CREATE INDEX IF NOT EXISTS idx_snapshots_project ON snapshots(project_id);
    CREATE INDEX IF NOT EXISTS idx_batch_tasks_project ON batch_tasks(project_id);
    -- M2.5: 新表索引
    CREATE INDEX IF NOT EXISTS idx_brand_assets_user ON brand_assets(user_id);
    CREATE INDEX IF NOT EXISTS idx_brand_assets_user_type ON brand_assets(user_id, type);
    CREATE INDEX IF NOT EXISTS idx_fonts_user ON fonts(user_id);
    CREATE INDEX IF NOT EXISTS idx_palettes_user ON palettes(user_id);
    CREATE INDEX IF NOT EXISTS idx_mark_layers_project ON mark_layers(project_id);
    CREATE INDEX IF NOT EXISTS idx_mark_layers_image ON mark_layers(image_id);
  `);

  // ─── 迁移:为已有 projects 表添加 user_id 列(2026-04-24) ───
  try {
    const cols = sqlite.prepare(`PRAGMA table_info(projects)`).all() as Array<{ name: string }>;
    const hasUserId = cols.some(c => c.name === 'user_id');
    if (!hasUserId) {
      console.log('[db] Migrating: ALTER TABLE projects ADD COLUMN user_id TEXT');
      sqlite.exec(`ALTER TABLE projects ADD COLUMN user_id TEXT`);
    }
    sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id)`);
  } catch (err) {
    console.error('[db] migration failed:', err);
  }

  // ─── 迁移:images 表补 parent_id / extra_data(早期 schema 漏了)─────
  try {
    const cols = sqlite.prepare(`PRAGMA table_info(images)`).all() as Array<{ name: string }>;
    const existing = new Set(cols.map(c => c.name));
    if (!existing.has('parent_id')) {
      sqlite.exec(`ALTER TABLE images ADD COLUMN parent_id INTEGER`);
    }
    if (!existing.has('extra_data')) {
      sqlite.exec(`ALTER TABLE images ADD COLUMN extra_data TEXT`);
    }
  } catch (err) {
    console.error('[db] images migration failed:', err);
  }

  // ─── 迁移:usage_records 升级 token 细目(M2.6) ─────
  try {
    const cols = sqlite.prepare(`PRAGMA table_info(usage_records)`).all() as Array<{ name: string }>;
    const existing = new Set(cols.map(c => c.name));
    const newCols: Array<[string, string]> = [
      ['user_id',         'TEXT'],
      ['batch_mode',      'TEXT'],
      ['batch_count',     'INTEGER'],
      ['input_tokens',    'INTEGER'],
      ['output_tokens',   'INTEGER'],
      ['thinking_tokens', 'INTEGER'],
      ['image_bytes_in',  'INTEGER'],
      ['image_bytes_out', 'INTEGER'],
      ['credits_charged', 'REAL'],
      ['duration_ms',     'INTEGER'],
      ['succeeded',       'INTEGER'],
      ['error_code',      'TEXT'],
    ];
    for (const [name, type] of newCols) {
      if (!existing.has(name)) {
        sqlite.exec(`ALTER TABLE usage_records ADD COLUMN ${name} ${type}`);
      }
    }
  } catch (err) {
    console.error('[db] usage_records migration failed:', err);
  }
}

// 启动时自动初始化
initDatabase();