// ============================================
// snapshot-codec (M2.7) — LZ 压缩 + 增量 patch
// 编码:
//   - prefix "v2:lz:"  → lz-string compressed full snapshot
//   - prefix "v2:dlt:" → JSON: { baseId: number, patch: JsonPatch[] }
//   - 无 prefix       → 旧版,直接 JSON.parse(向后兼容)
// 策略:每 N(默认 10)次全量,中间存 patch
// ============================================

import 'server-only';
import LZString from 'lz-string';
import * as jsonpatch from 'fast-json-patch';

const FULL_PREFIX = 'v2:lz:';
const DELTA_PREFIX = 'v2:dlt:';

export interface DeltaSnapshot {
  baseId: number;
  patch: jsonpatch.Operation[];
}

/** 把任意 canvas state 序列化 + lz 压缩 */
export function encodeFullSnapshot(state: unknown): string {
  const json = JSON.stringify(state);
  const compressed = LZString.compressToBase64(json);
  return FULL_PREFIX + compressed;
}

/** 增量 = 跟 baseState 的 diff */
export function encodeDeltaSnapshot(baseId: number, baseState: unknown, currentState: unknown): string {
  const patch = jsonpatch.compare(baseState as object, currentState as object);
  const payload: DeltaSnapshot = { baseId, patch };
  // 增量也用 lz 压缩(连续小修改时收益明显)
  const compressed = LZString.compressToBase64(JSON.stringify(payload));
  return DELTA_PREFIX + compressed;
}

/** 解码:返回完整 canvas state(自动透传旧无 prefix 版本) */
export function decodeSnapshot(
  encoded: string,
  resolveBase?: (baseId: number) => string | null,   // 拉 base 全量(回调)
): unknown {
  if (!encoded) return null;

  if (encoded.startsWith(FULL_PREFIX)) {
    const json = LZString.decompressFromBase64(encoded.slice(FULL_PREFIX.length));
    if (!json) throw new Error('snapshot lz-decompress failed');
    return JSON.parse(json);
  }

  if (encoded.startsWith(DELTA_PREFIX)) {
    if (!resolveBase) throw new Error('decodeSnapshot: delta requires resolveBase callback');
    const json = LZString.decompressFromBase64(encoded.slice(DELTA_PREFIX.length));
    if (!json) throw new Error('snapshot delta lz-decompress failed');
    const { baseId, patch } = JSON.parse(json) as DeltaSnapshot;
    const baseEncoded = resolveBase(baseId);
    if (!baseEncoded) throw new Error(`snapshot base ${baseId} not found`);
    const baseState = decodeSnapshot(baseEncoded, resolveBase);
    return jsonpatch.applyPatch(structuredClone(baseState), patch).newDocument;
  }

  // 旧版 (v1) — 直接 JSON
  try { return JSON.parse(encoded); } catch { return null; }
}

/** 估算压缩比例(诊断用) */
export function compressionStats(state: unknown): {
  rawBytes: number;
  fullEncodedBytes: number;
  ratio: number;
} {
  const json = JSON.stringify(state);
  const enc = encodeFullSnapshot(state);
  return {
    rawBytes: json.length,
    fullEncodedBytes: enc.length,
    ratio: enc.length / json.length,
  };
}

export const SNAPSHOT_FULL_INTERVAL = 10;  // 每 10 次快照存全量,中间存 delta
