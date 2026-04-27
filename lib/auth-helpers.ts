// ============================================
// auth-helpers (M1.2) — users 表 CRUD + 密码工具
// 仅 server 侧使用（bcryptjs 是 Node 模块）
// ============================================

import 'server-only';
import { nanoid } from 'nanoid';
import { eq, isNull } from 'drizzle-orm';
import { db } from './db-sqlite';
import { users, projects } from './db-schema';
import { hashPassword, verifyPassword, validatePasswordStrength } from './password';

// re-export 给消费者方便 import
export { hashPassword, verifyPassword, validatePasswordStrength };

// ─── User CRUD ──────────────────────────────────

export type UserRow = typeof users.$inferSelect;

function nowIso(): string {
  return new Date().toISOString();
}

function parseProviders(row: UserRow): string[] {
  try {
    const arr = JSON.parse(row.providers);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function getUserById(id: string): Promise<UserRow | null> {
  const rows = db.select().from(users).where(eq(users.id, id)).all();
  return rows[0] ?? null;
}

export async function getUserByEmail(email: string): Promise<UserRow | null> {
  const e = email.trim().toLowerCase();
  const rows = db.select().from(users).where(eq(users.email, e)).all();
  return rows[0] ?? null;
}

export interface CreateUserInput {
  email: string;
  name?: string;
  password?: string;        // 提供则 hash 存 password_hash
  provider: 'email' | 'google' | 'dev';
  externalId?: string;      // Google providerAccountId / dev_<email>
  avatarUrl?: string;
}

export async function createUser(input: CreateUserInput): Promise<UserRow> {
  const email = input.email.trim().toLowerCase();
  const id = input.externalId
    || (input.provider === 'email' ? `user_${nanoid(12)}` : `${input.provider}_${nanoid(12)}`);
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const ts = nowIso();

  db.insert(users).values({
    id,
    email,
    name: input.name ?? null,
    avatarUrl: input.avatarUrl ?? null,
    providers: JSON.stringify([input.provider]),
    passwordHash,
    plan: 'free',
    creditsBalance: 100,
    createdAt: ts,
    updatedAt: ts,
    lastLoginAt: ts,
  }).run();

  const row = await getUserById(id);
  if (!row) throw new Error('createUser: insert succeeded but read failed');
  return row;
}

/**
 * 同 email 多 provider 归一:已存在 → 把新 provider 加进数组
 * 返回最终的 user row
 */
export async function linkProviderToUser(
  email: string,
  provider: 'email' | 'google' | 'dev',
): Promise<UserRow | null> {
  const user = await getUserByEmail(email);
  if (!user) return null;
  const arr = parseProviders(user);
  if (arr.includes(provider)) return user;
  arr.push(provider);
  db.update(users)
    .set({ providers: JSON.stringify(arr), updatedAt: nowIso() })
    .where(eq(users.id, user.id))
    .run();
  return await getUserById(user.id);
}

export async function touchLastLogin(userId: string): Promise<void> {
  db.update(users)
    .set({ lastLoginAt: nowIso(), updatedAt: nowIso() })
    .where(eq(users.id, userId))
    .run();
}

export async function updateUserProfile(
  userId: string,
  patch: { name?: string; avatarUrl?: string | null },
): Promise<UserRow | null> {
  const set: Record<string, unknown> = { updatedAt: nowIso() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.avatarUrl !== undefined) set.avatarUrl = patch.avatarUrl;
  db.update(users).set(set).where(eq(users.id, userId)).run();
  return await getUserById(userId);
}

export async function changePassword(
  userId: string,
  oldPassword: string,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const u = await getUserById(userId);
  if (!u) return { ok: false, reason: '用户不存在' };
  if (!u.passwordHash) return { ok: false, reason: '该账号未设置密码(可能仅用 OAuth 登录)' };
  const valid = await verifyPassword(oldPassword, u.passwordHash);
  if (!valid) return { ok: false, reason: '旧密码错误' };
  const strength = validatePasswordStrength(newPassword);
  if (!strength.ok) return { ok: false, reason: strength.reason ?? '密码强度不足' };
  const hash = await hashPassword(newPassword);
  db.update(users)
    .set({ passwordHash: hash, updatedAt: nowIso() })
    .where(eq(users.id, userId))
    .run();
  return { ok: true };
}

export async function unlinkProvider(
  userId: string,
  provider: 'email' | 'google',
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const u = await getUserById(userId);
  if (!u) return { ok: false, reason: '用户不存在' };
  const arr = parseProviders(u);
  if (!arr.includes(provider)) return { ok: false, reason: `当前未绑定 ${provider}` };
  if (arr.length <= 1) return { ok: false, reason: '至少保留一种登录方式' };
  const next = arr.filter(p => p !== provider);
  // 解绑 email 时清掉 password_hash
  const set: Record<string, unknown> = {
    providers: JSON.stringify(next),
    updatedAt: nowIso(),
  };
  if (provider === 'email') set.passwordHash = null;
  db.update(users).set(set).where(eq(users.id, userId)).run();
  return { ok: true };
}

// ─── Credits ────────────────────────────────────

export async function chargeCredits(
  userId: string,
  amount: number,
): Promise<{ ok: true; remaining: number } | { ok: false; reason: string; remaining: number }> {
  const u = await getUserById(userId);
  if (!u) return { ok: false, reason: '用户不存在', remaining: 0 };
  if (u.creditsBalance < amount) {
    return { ok: false, reason: '余额不足', remaining: u.creditsBalance };
  }
  const remaining = u.creditsBalance - amount;
  db.update(users)
    .set({ creditsBalance: remaining, updatedAt: nowIso() })
    .where(eq(users.id, userId))
    .run();
  return { ok: true, remaining };
}

// ─── 旧数据迁移 ─────────────────────────────────

/**
 * 把 user_id=NULL 的旧 projects 全部归到首位真实用户
 * 仅在该用户首次登录时跑一次
 */
export async function migrateOrphanedProjects(targetUserId: string): Promise<number> {
  const orphaned = db
    .select({ id: projects.id })
    .from(projects)
    .where(isNull(projects.userId))
    .all();
  if (orphaned.length === 0) return 0;
  db.update(projects)
    .set({ userId: targetUserId })
    .where(isNull(projects.userId))
    .run();
  return orphaned.length;
}

// ─── 辅助 ───────────────────────────────────────

export function getProviders(user: UserRow): string[] {
  return parseProviders(user);
}
