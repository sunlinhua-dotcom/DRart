// snapshot-codec 测试 — 直接 import 不依赖 server-only
// 注意:lib/snapshot-codec.ts 有 'server-only',测试需要分离纯函数
// 暂时用 vi.mock 绕开 server-only

import { describe, it, expect, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  encodeFullSnapshot,
  encodeDeltaSnapshot,
  decodeSnapshot,
  compressionStats,
} from '@/lib/snapshot-codec';

describe('snapshot-codec', () => {
  it('encodeFullSnapshot + decodeSnapshot 往返一致', () => {
    const state = { nodes: [1, 2, 3], items: ['a', 'b'], meta: { v: 1 } };
    const encoded = encodeFullSnapshot(state);
    expect(encoded.startsWith('v2:lz:')).toBe(true);
    expect(decodeSnapshot(encoded)).toEqual(state);
  });

  it('encodeFullSnapshot 大对象压缩比明显', () => {
    // 模拟一个真实大快照 — 50 个节点 + 重复结构
    const big = {
      nodes: Array.from({ length: 50 }, (_, i) => ({
        id: `node-${i}`,
        position: { x: i * 10, y: i * 20 },
        data: { label: '节点描述描述描述', operation: '生成', timestamp: 1700000000000 + i },
      })),
      edges: Array.from({ length: 49 }, (_, i) => ({
        id: `edge-${i}-${i+1}`,
        source: `node-${i}`,
        target: `node-${i+1}`,
        type: 'operationEdge',
      })),
    };
    const stats = compressionStats(big);
    expect(stats.ratio).toBeLessThan(0.5);  // 压缩到 < 50% 算合格
  });

  it('encodeDeltaSnapshot + decode 还原完整 state', () => {
    const baseState = { items: ['a', 'b', 'c'], count: 3 };
    const newState = { items: ['a', 'b', 'c', 'd'], count: 4 };

    const baseEncoded = encodeFullSnapshot(baseState);
    const deltaEncoded = encodeDeltaSnapshot(99, baseState, newState);
    expect(deltaEncoded.startsWith('v2:dlt:')).toBe(true);

    const resolveBase = (id: number): string | null => id === 99 ? baseEncoded : null;
    const decoded = decodeSnapshot(deltaEncoded, resolveBase);
    expect(decoded).toEqual(newState);
  });

  it('decodeSnapshot 对旧 v1(无前缀)向后兼容', () => {
    const legacy = JSON.stringify({ legacy: true });
    expect(decodeSnapshot(legacy)).toEqual({ legacy: true });
  });
});
