// ============================================
// password.ts — 密码 hash / 校验 / 强度检查纯函数
// 不引 server-only,可在 Node 任意上下文 / vitest 中跑
// ============================================

import bcrypt from 'bcryptjs';

const BCRYPT_COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** 弱密码兜底校验(前端也会做) */
export function validatePasswordStrength(pw: string): { ok: boolean; reason?: string } {
  if (!pw || pw.length < 8) return { ok: false, reason: '密码至少 8 位' };
  if (/^\d+$/.test(pw)) return { ok: false, reason: '密码不能全是数字' };
  if (/^(.)\1+$/.test(pw)) return { ok: false, reason: '密码不能全是同一字符' };
  return { ok: true };
}
