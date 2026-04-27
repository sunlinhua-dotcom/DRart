// ============================================
// batch-strategy (M3.1) — 横切所有"批量出 N 图"场景的统一框架
// 提供:
//   - pickBestGrid(n)        找最佳 rows×cols 布局
//   - planBatch(opts)        规划独立 vs 网格 + 成本估算
//   - splitGridImage(...)    后端切片(浏览器/Node 双栈)
// ============================================

export type BatchMode = 'independent' | 'grid' | 'balanced' | 'auto';

export interface GridLayout {
  rows: number;
  cols: number;
  /** 总格数(可能 > count,空格用提示词标白) */
  totalCells: number;
  /** 单格分辨率(整图 4K 时) */
  cellSize: { w: number; h: number };
  /** 整图建议尺寸 */
  outputSize: { w: number; h: number };
}

export interface BatchOptions {
  count: number;                    // N (1~25)
  mode?: BatchMode;                 // 默认 auto
  baseResolution?: number;          // 网格模式下整图最大边(默认 4096)
  preferQuality?: boolean;          // true → 即使 N≥7 也默认 independent
  modelKey?: string;                // 用于成本估算(默认 gemini-image)
  useBatchApi?: boolean;            // 走 Batch API 异步 50% 折扣
}

export interface BatchPlan {
  mode: 'independent' | 'grid' | 'balanced';
  layout?: GridLayout;
  /** balanced 模式专用:把 N 张拆成的 chunks 数 */
  chunks?: number;
  totalCalls: number;
  estimatedCredits: number;
  estimatedDurationMs: number;
  warnings: string[];
}

// ─── 布局算法 ───────────────────────────────────

/**
 * 找最接近正方形且 rows×cols >= N 的最小组合
 * 偏好横向(cols ≥ rows),让 3-视图返回 3×1 横排
 */
export function pickBestGrid(n: number): { rows: number; cols: number } {
  if (n <= 0) return { rows: 0, cols: 0 };
  if (n === 1) return { rows: 1, cols: 1 };
  if (n === 2) return { rows: 1, cols: 2 };
  if (n === 3) return { rows: 1, cols: 3 };
  if (n === 4) return { rows: 2, cols: 2 };

  // 通用:从 ceil(sqrt(n)) 开始,找 cols
  const sqrt = Math.ceil(Math.sqrt(n));
  let best: { rows: number; cols: number } | null = null;
  let bestWaste = Infinity;
  for (let cols = sqrt; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cells = rows * cols;
    const waste = cells - n;                  // 空格数
    const ratio = cols / rows;
    // 偏好接近 1.0~1.5,且空格数 ≤ 3
    if (waste <= 3 && ratio >= 1 && ratio <= 2) {
      const score = waste * 10 + Math.abs(ratio - 1.2) * 3;
      if (score < bestWaste) { bestWaste = score; best = { rows, cols }; }
    }
  }
  return best ?? { rows: Math.ceil(n / sqrt), cols: sqrt };
}

export function buildGridLayout(n: number, baseResolution = 1024): GridLayout {
  const { rows, cols } = pickBestGrid(n);
  const cellW = Math.floor(baseResolution / cols);
  const cellH = Math.floor(baseResolution / rows);
  return {
    rows,
    cols,
    totalCells: rows * cols,
    cellSize: { w: cellW, h: cellH },
    outputSize: { w: cellW * cols, h: cellH * rows },
  };
}

// ─── 成本估算(简化模型,真实计费需查 usage_records) ─

/**
 * 简化模型:Gemini 3 Flash Image 1024×1024 ≈ 0.04 USD = 0.04 credits
 *   - independent: N × 0.04
 *   - grid: 1 × 0.06(4K 大图,稍贵但远低于 N×)
 *   - Batch API: -50%
 * 这只是 UI 的"事前预算",最终扣费以 server 实际记账为准
 */
function estimateCreditsIndependent(n: number, useBatch: boolean): number {
  const perImage = 0.04;
  const batchDiscount = useBatch ? 0.5 : 1;
  return Math.round(n * perImage * batchDiscount * 1000) / 1000;
}

function estimateCreditsGrid(useBatch: boolean): number {
  const perCall = 0.06;
  const batchDiscount = useBatch ? 0.5 : 1;
  return Math.round(perCall * batchDiscount * 1000) / 1000;
}

function estimateDuration(mode: 'independent' | 'grid', n: number): number {
  if (mode === 'grid') return 30_000;  // ~30s 一张大图
  // independent 实际并发但有限流
  const concurrency = 3;
  const perImage = 12_000;
  const waves = Math.ceil(n / concurrency);
  return waves * perImage;
}

// ─── 决策 ───────────────────────────────────────

export function planBatch(opts: BatchOptions): BatchPlan {
  // baseResolution 1024 = Gemini Nano Banana 实际输出尺寸(它不会因为 prompt 网格大就放大输出,
  // 老版本 4096 默认是错的,会让 selector 显示假尺寸)。1×N 横排时 Gemini 偶尔会出 ~1792,
  // 但 1024 是保守下限,让用户看到真实的"单格 341×341 / 511×1024"等数字,自己判断是否能接受。
  const { count, mode = 'auto', baseResolution = 1024, preferQuality = false, useBatchApi = false } = opts;
  const warnings: string[] = [];

  if (count < 1) {
    return {
      mode: 'independent',
      totalCalls: 0,
      estimatedCredits: 0,
      estimatedDurationMs: 0,
      warnings: ['count < 1'],
    };
  }

  // N=1 没有 grid 意义
  if (count === 1) {
    return {
      mode: 'independent',
      totalCalls: 1,
      estimatedCredits: estimateCreditsIndependent(1, useBatchApi),
      estimatedDurationMs: estimateDuration('independent', 1),
      warnings,
    };
  }

  // 决定默认模式
  let resolved: 'independent' | 'grid' | 'balanced';
  if (mode === 'independent') resolved = 'independent';
  else if (mode === 'grid') resolved = 'grid';
  else if (mode === 'balanced') resolved = 'balanced';
  else {
    // auto
    if (count <= 2) resolved = 'independent';
    else if (preferQuality) resolved = 'independent';
    else if (count >= 6) resolved = 'balanced';   // 6+ 张时默认推荐平衡(grid 太糊,independent 太贵)
    else resolved = 'grid';
  }

  // 平衡模式:拆成 ceil(N/3) 个 1×3 chunk,每 chunk 1 次 API
  if (resolved === 'balanced' && count >= 4) {
    const chunkSize = 3;
    const chunks = Math.ceil(count / chunkSize);
    // 每个 chunk 单格 ~ (baseResolution × 1.5) / 3 — 偏乐观估计(假设 Gemini 1×3 输出 ~1792 wide)
    // 实测当 baseResolution=1024 时 cellW = 512,这是保守下限;Gemini 实际可能给到 597。
    const cellW = Math.floor((baseResolution * 1.5) / chunkSize);
    const cellH = baseResolution;
    return {
      mode: 'balanced',
      layout: { rows: 1, cols: 3, totalCells: 3, cellSize: { w: cellW, h: cellH }, outputSize: { w: cellW * 3, h: cellH } },
      chunks,
      totalCalls: chunks,
      estimatedCredits: estimateCreditsGrid(useBatchApi) * chunks,
      estimatedDurationMs: estimateDuration('grid', count) * chunks,
      warnings: cellW < 500 ? [`平衡模式单格 ${cellW}×${cellH},仍偏小`] : [],
    };
  }

  if (resolved === 'grid') {
    const layout = buildGridLayout(count, baseResolution);
    if (layout.cellSize.w < 800 || layout.cellSize.h < 800) {
      warnings.push(`网格单格仅 ${layout.cellSize.w}×${layout.cellSize.h},质量可能受限,考虑改独立模式`);
    }
    if (layout.totalCells > count) {
      warnings.push(`布局 ${layout.rows}×${layout.cols} 有 ${layout.totalCells - count} 个空格,会用提示词标白`);
    }
    return {
      mode: 'grid',
      layout,
      totalCalls: 1,
      estimatedCredits: estimateCreditsGrid(useBatchApi),
      estimatedDurationMs: estimateDuration('grid', count),
      warnings,
    };
  }

  // independent
  if (count >= 7) {
    warnings.push(`独立模式将多花 ${count}× credits,推荐改网格模式省 ~${Math.round((1 - estimateCreditsGrid(useBatchApi) / estimateCreditsIndependent(count, useBatchApi)) * 100)}%`);
  }
  return {
    mode: 'independent',
    totalCalls: count,
    estimatedCredits: estimateCreditsIndependent(count, useBatchApi),
    estimatedDurationMs: estimateDuration('independent', count),
    warnings,
  };
}

// ─── Grid 切片(浏览器/Node 双栈) ───────────────

/**
 * 把一张 rows×cols 的网格图切成多张子图
 * - 浏览器:用 canvas drawImage(用于 SmartCanvas 内联)
 * - Node:用 sharp(server action 内调用,详见 lib/grid-split-server.ts)
 */
export async function splitGridImageInBrowser(
  imageDataUri: string,
  rows: number,
  cols: number,
  expectedCount: number,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cellW = img.width / cols;
      const cellH = img.height / rows;
      const out: string[] = [];
      let produced = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (produced >= expectedCount) break;
          const canvas = document.createElement('canvas');
          canvas.width = cellW;
          canvas.height = cellH;
          const ctx = canvas.getContext('2d');
          if (!ctx) { reject(new Error('canvas ctx null')); return; }
          ctx.drawImage(img, c * cellW, r * cellH, cellW, cellH, 0, 0, cellW, cellH);
          out.push(canvas.toDataURL('image/png'));
          produced++;
        }
      }
      resolve(out);
    };
    img.onerror = (e) => reject(e);
    img.src = imageDataUri;
  });
}
