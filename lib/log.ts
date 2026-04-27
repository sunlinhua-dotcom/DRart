// ============================================
// 轻量日志工具 (P1-15)
// devLog: 仅在 NODE_ENV !== 'production' 输出
// errorLog: 任何环境都输出（错误必须可见）
// ============================================

const IS_DEV = process.env.NODE_ENV !== 'production';

export function devLog(...args: unknown[]): void {
  if (IS_DEV) console.log(...args);
}

export function errorLog(...args: unknown[]): void {
  console.error(...args);
}
