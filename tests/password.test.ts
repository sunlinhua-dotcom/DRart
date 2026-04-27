import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
} from '@/lib/password';

describe('auth-helpers · 密码工具', () => {
  it('hashPassword + verifyPassword 配对', async () => {
    const hash = await hashPassword('Hunter2!Fish');
    expect(hash).toBeTruthy();
    expect(hash).not.toBe('Hunter2!Fish');
    expect(await verifyPassword('Hunter2!Fish', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });

  it('validatePasswordStrength 拦截弱密码', () => {
    expect(validatePasswordStrength('').ok).toBe(false);
    expect(validatePasswordStrength('1234567').ok).toBe(false);  // < 8
    expect(validatePasswordStrength('12345678').ok).toBe(false); // 全数字
    expect(validatePasswordStrength('aaaaaaaa').ok).toBe(false); // 全同字符
  });

  it('validatePasswordStrength 接受合理密码', () => {
    expect(validatePasswordStrength('Hunter2!').ok).toBe(true);
    expect(validatePasswordStrength('mypassword').ok).toBe(true);
    expect(validatePasswordStrength('abc12345').ok).toBe(true);
  });
});
