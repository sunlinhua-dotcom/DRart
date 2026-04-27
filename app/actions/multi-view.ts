'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — 多视图生成 (M4.2 重写)
// 支持任意 N 张视角(2/3/4/6/8/9/12/16),独立 vs 网格双模式
// 网格模式:1× API 出 grid 大图 + sharp 切片,credits ↓ 67%~96%
// ============================================

import { getImageModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { devLog, errorLog } from '@/lib/log';
import { pickBestGrid, buildGridLayout } from '@/lib/batch-strategy';
import { splitGridImage } from '@/lib/grid-split-server';

export type MultiViewMode = 'independent' | 'grid' | 'balanced';
//   independent: N 次 1024×1024 — 最贵,最清晰
//   grid:        1 次 N 格大图 — 最便宜,N 大就糊(9 视图 = 341×341)
//   balanced:    ceil(N/3) 次 1×3 横排 grid — 折中:每张 ~597×1024,3 次 API 钱中等

export interface MultiViewRequest {
  imageData: string;
  /** 期望视角数(向后兼容旧字符串值);新代码请直接传 number */
  count?: number;
  /** @deprecated 保留向后兼容,转换为 count 处理 */
  mode?: '3-view' | '9-view';
  /** 'grid' 默认(便宜),'independent' 用户显式选择高质量 */
  batchMode?: MultiViewMode;
  /** 自定义视角标签;不传则用预设(0~360 等距 + 俯视) */
  angles?: string[];
}

export interface ViewResult {
  angle: string;
  imageData?: string;
  error?: string;
}

export interface MultiViewResponse {
  success: boolean;
  views: ViewResult[];
  error?: string;
  /** M4.2 新增:实际使用的模式 + 调用次数,用于 usage_records */
  usage?: {
    mode: MultiViewMode;
    apiCalls: number;
    durationMs: number;
  };
}

const SCENE_PRESERVE = `STRICT REQUIREMENT (must obey, do not deviate):
- This is the SAME scene as the input image, NOT a new image
- Keep EVERY subject, character, animal, food, prop, tool, decoration, and background element from the input
- Keep the SAME lighting, mood, style, color grading, and overall composition
- Only the CAMERA POSITION rotates around the scene
- Do NOT remove, replace, simplify, or add any elements
- Do NOT switch to a "product photo on white background" style
- Do NOT crop down to a single object
保留输入图里的全部主体、所有道具、整个场景、光照、风格、色调;只是相机视角变了。`;

// 不同 N 的角度预设(360° 等分 + 必要时俯视)
function presetAnglesForCount(n: number): string[] {
  if (n <= 0) return [];
  if (n === 1) return ['正面 0°'];
  if (n === 2) return ['正面 0°', '侧面 90°'];
  if (n === 3) return ['正面 0°', '侧面 90°', '背面 180°'];
  if (n === 4) return ['正面 0°', '右侧 90°', '背面 180°', '左侧 270°'];
  if (n === 6) return ['正面 0°', '右前 60°', '右后 120°', '背面 180°', '左后 240°', '左前 300°'];
  if (n === 8) return ['0°', '45°', '90°', '135°', '180°', '225°', '270°', '315°'];
  if (n === 9) return ['0°', '45°', '90°', '135°', '180°', '225°', '270°', '315°', '俯视'];
  if (n === 12) return ['0°', '30°', '60°', '90°', '120°', '150°', '180°', '210°', '240°', '270°', '300°', '330°'];
  if (n === 16) return Array.from({ length: 16 }, (_, i) => `${(i * 22.5).toFixed(1)}°`);
  // 通用:等分一圈
  return Array.from({ length: n }, (_, i) => `${Math.round((i * 360) / n)}°`);
}

function buildSingleViewPrompt(angleLabel: string): string {
  return `Re-render the input image scene from camera angle: ${angleLabel}.\n${SCENE_PRESERVE}`;
}

function buildGridPrompt(angles: string[], rows: number, cols: number): string {
  const lines: string[] = [
    `Generate ONE image that is a ${rows}×${cols} STRICT EQUAL GRID, no borders, no gutters, no labels.`,
    `Each cell shows the SAME scene from a different camera angle.`,
    SCENE_PRESERVE,
    '',
    `Cell-by-cell angles (left-to-right, top-to-bottom):`,
  ];
  angles.forEach((a, i) => {
    const r = Math.floor(i / cols) + 1;
    const c = (i % cols) + 1;
    lines.push(`  cell (${r},${c}): camera angle ${a}`);
  });
  // 空格(grid 容量 > N 时)
  for (let i = angles.length; i < rows * cols; i++) {
    const r = Math.floor(i / cols) + 1;
    const c = (i % cols) + 1;
    lines.push(`  cell (${r},${c}): empty white space`);
  }
  lines.push('');
  lines.push(`Output a single ${rows}×${cols} grid image, no text overlays.`);
  return lines.join('\n');
}

// ─── 单图调用 ───────────────────────────────────

async function callImageModel(parts: Array<Record<string, unknown>>): Promise<string | null> {
  const requestBody = {
    contents: [{ parts }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      temperature: 1,
      topP: 0.95,
      topK: 40,
    },
  };

  const endpoint = getImageModelEndpoint();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      errorLog('[multi-view] API Error:', response.status, errText.substring(0, 200));
      return null;
    }

    const data = await response.json();
    if (data.candidates?.[0]?.content?.parts) {
      for (const part of data.candidates[0].content.parts) {
        if (part.thought === true) continue;
        const imgPart = part.inline_data || part.inlineData;
        if (imgPart) {
          const mime = imgPart.mime_type || imgPart.mimeType || 'image/png';
          return `data:${mime};base64,${imgPart.data}`;
        }
      }
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// ─── 主函数 ─────────────────────────────────────

export async function multiViewAction(req: MultiViewRequest): Promise<MultiViewResponse> {
  const startedAt = Date.now();

  if (!isApiKeyConfigured()) {
    return { success: false, views: [], error: '未配置 API Key' };
  }

  // 解析 count(向后兼容 mode 字符串)
  const count = req.count ?? (req.mode === '9-view' ? 9 : req.mode === '3-view' ? 3 : 3);
  if (count < 1 || count > 25) {
    return { success: false, views: [], error: 'count 必须在 1~25 之间' };
  }

  const angles = req.angles ?? presetAnglesForCount(count);
  const batchMode: MultiViewMode = req.batchMode ?? (count >= 3 ? 'grid' : 'independent');

  devLog(`[multi-view] count=${count}, mode=${batchMode}`);

  const dataUri = await resolveImageData(req.imageData);
  if (!dataUri || !dataUri.startsWith('data:')) {
    return { success: false, views: [], error: '图片读取失败' };
  }

  // ─── 平衡模式:每 3 张 1 次 1×3 横排 grid,共 ceil(count/3) 次 API ─────
  // 单张分辨率 ~597×1024,比 3×3 (341×341) 提升 4 倍像素;比独立模式省 2/3 成本
  if (batchMode === 'balanced' && count >= 4) {
    const chunkSize = 3;
    const chunks: string[][] = [];
    for (let i = 0; i < angles.length; i += chunkSize) {
      chunks.push(angles.slice(i, i + chunkSize));
    }
    const base64Data = dataUri.split(',')[1];
    const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

    try {
      const allViews: ViewResult[] = [];
      for (const chunkAngles of chunks) {
        const cols = chunkAngles.length;
        const gridPrompt = buildGridPrompt(chunkAngles, 1, cols);
        const parts = [
          { inline_data: { mime_type: mimeType, data: base64Data } },
          { text: gridPrompt },
        ];
        const gridImage = await callImageModel(parts);
        if (!gridImage) throw new Error('chunk grid failed');
        const slices = await splitGridImage(gridImage, 1, cols, chunkAngles.length);
        slices.forEach((data, i) => {
          allViews.push({ angle: chunkAngles[i] ?? `view-${allViews.length + 1}`, imageData: data });
        });
      }
      return {
        success: true,
        views: allViews,
        usage: { mode: 'balanced', apiCalls: chunks.length, durationMs: Date.now() - startedAt },
      };
    } catch (err) {
      errorLog('[multi-view] balanced mode failed,降级到 independent', err);
    }
  }

  // ─── 网格模式:1× API + 切片 ─────
  if (batchMode === 'grid' && count >= 2) {
    const layout = buildGridLayout(count);
    const gridPrompt = buildGridPrompt(angles, layout.rows, layout.cols);
    const base64Data = dataUri.split(',')[1];
    const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

    const parts = [
      { inline_data: { mime_type: mimeType, data: base64Data } },
      { text: gridPrompt },
    ];

    try {
      const gridImage = await callImageModel(parts);
      if (!gridImage) {
        return { success: false, views: [], error: '网格图生成失败' };
      }
      const slices = await splitGridImage(gridImage, layout.rows, layout.cols, count);
      const views: ViewResult[] = slices.map((data, i) => ({
        angle: angles[i] ?? `view-${i + 1}`,
        imageData: data,
      }));
      return {
        success: true,
        views,
        usage: {
          mode: 'grid',
          apiCalls: 1,
          durationMs: Date.now() - startedAt,
        },
      };
    } catch (err) {
      errorLog('[multi-view] grid mode failed', err);
      // 降级到 independent
    }
  }

  // ─── 独立模式:N× API 并发 ──────
  const concurrency = 3;
  const results: ViewResult[] = [];

  // 分批并发,避免被限流
  for (let i = 0; i < angles.length; i += concurrency) {
    const slice = angles.slice(i, i + concurrency);
    const settled = await Promise.allSettled(slice.map(angle =>
      callImageModel([
        { inline_data: { mime_type: dataUri.split(';')[0].split(':')[1] || 'image/jpeg', data: dataUri.split(',')[1] } },
        { text: buildSingleViewPrompt(angle) },
      ])
    ));
    settled.forEach((r, j) => {
      const angle = slice[j];
      if (r.status === 'fulfilled' && r.value) {
        results.push({ angle, imageData: r.value });
      } else {
        results.push({
          angle,
          error: r.status === 'rejected' ? String(r.reason) : '生成失败',
        });
      }
    });
  }

  const successCount = results.filter(v => v.imageData).length;
  return {
    success: successCount > 0,
    views: results,
    error: successCount === 0 ? '所有视图生成均失败' : undefined,
    usage: {
      mode: 'independent',
      apiCalls: angles.length,
      durationMs: Date.now() - startedAt,
    },
  };
}
