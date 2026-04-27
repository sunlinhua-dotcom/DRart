// ============================================
// fetchWithTimeout — 给所有 server-side fetch 加超时保护
// 不同操作类型使用不同的默认超时
// ============================================

import 'server-only';

export type ApiOpKind = 'lite' | 'image' | 'image-edit';

const DEFAULT_TIMEOUTS: Record<ApiOpKind, number> = {
  lite: 60_000,        // 识别 / OCR：60s 够了
  image: 120_000,      // 文生图 / 单视图：2min
  'image-edit': 120_000, // 编辑 / 修复 / Mark：2min
};

interface FetchWithTimeoutOptions extends RequestInit {
  /** 超时时间（毫秒）。不传则按 kind 取默认 */
  timeoutMs?: number;
  /** 操作类型，用于决定默认超时 */
  kind?: ApiOpKind;
}

/**
 * 带超时的 fetch；超时返回 AbortError
 *
 * @example
 *   const r = await fetchWithTimeout(url, { method: 'POST', body, kind: 'image' });
 */
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const { timeoutMs, kind = 'image', ...rest } = options;
  const t = timeoutMs ?? DEFAULT_TIMEOUTS[kind];

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), t);

  try {
    return await fetch(url, { ...rest, signal: ac.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** 把 AbortError 标准化为可读的中文错误对象 */
export function describeFetchError(err: unknown, kind: ApiOpKind = 'image'): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') {
      const sec = Math.round((DEFAULT_TIMEOUTS[kind] || 90000) / 1000);
      return `请求超时（${sec}s）。请检查网络或稍后重试。`;
    }
    return err.message;
  }
  return String(err);
}
