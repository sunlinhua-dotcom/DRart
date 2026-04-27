import { describe, it, expect } from 'vitest';
import { pickBestGrid, planBatch, buildGridLayout } from '@/lib/batch-strategy';

describe('batch-strategy · pickBestGrid', () => {
  it('小数量给出预期布局', () => {
    expect(pickBestGrid(2)).toEqual({ rows: 1, cols: 2 });
    expect(pickBestGrid(3)).toEqual({ rows: 1, cols: 3 });
    expect(pickBestGrid(4)).toEqual({ rows: 2, cols: 2 });
  });

  it('6 → 3×2,8 → 4×2,9 → 3×3', () => {
    expect(pickBestGrid(6)).toEqual({ rows: 2, cols: 3 });
    expect(pickBestGrid(8)).toEqual({ rows: 2, cols: 4 });
    expect(pickBestGrid(9)).toEqual({ rows: 3, cols: 3 });
  });

  it('12 → 4×3 / 16 → 4×4', () => {
    expect(pickBestGrid(12)).toEqual({ rows: 3, cols: 4 });
    expect(pickBestGrid(16)).toEqual({ rows: 4, cols: 4 });
  });

  it('总格数 ≥ N', () => {
    for (let n = 1; n <= 25; n++) {
      const { rows, cols } = pickBestGrid(n);
      expect(rows * cols).toBeGreaterThanOrEqual(n);
    }
  });
});

describe('batch-strategy · buildGridLayout', () => {
  it('4096 总尺寸下,9 视图单格 1365×1365', () => {
    const l = buildGridLayout(9);
    expect(l.cellSize.w).toBe(1365);
    expect(l.cellSize.h).toBe(1365);
    expect(l.totalCells).toBe(9);
  });
});

describe('batch-strategy · planBatch', () => {
  it('N=1 强制 independent', () => {
    const p = planBatch({ count: 1, mode: 'auto' });
    expect(p.mode).toBe('independent');
    expect(p.totalCalls).toBe(1);
  });

  it('N=2 默认 independent', () => {
    const p = planBatch({ count: 2, mode: 'auto' });
    expect(p.mode).toBe('independent');
  });

  it('N=9 默认 grid 且 totalCalls=1', () => {
    const p = planBatch({ count: 9, mode: 'auto' });
    expect(p.mode).toBe('grid');
    expect(p.totalCalls).toBe(1);
    expect(p.layout?.rows).toBe(3);
    expect(p.layout?.cols).toBe(3);
  });

  it('N=9 独立模式预算 ≈ 9× grid', () => {
    const indep = planBatch({ count: 9, mode: 'independent' });
    const grid = planBatch({ count: 9, mode: 'grid' });
    expect(indep.estimatedCredits).toBeGreaterThan(grid.estimatedCredits * 5);
  });

  it('preferQuality 即使 N≥7 也走 independent', () => {
    const p = planBatch({ count: 9, mode: 'auto', preferQuality: true });
    expect(p.mode).toBe('independent');
  });

  it('Batch API 减半', () => {
    const a = planBatch({ count: 9, mode: 'grid', useBatchApi: false });
    const b = planBatch({ count: 9, mode: 'grid', useBatchApi: true });
    expect(b.estimatedCredits).toBeCloseTo(a.estimatedCredits / 2, 3);
  });

  it('独立模式 N≥7 给警告', () => {
    const p = planBatch({ count: 9, mode: 'independent' });
    expect(p.warnings.some(w => w.includes('多花'))).toBe(true);
  });
});
