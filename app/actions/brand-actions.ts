'use server';

// ============================================
// brand-actions (M5) — 品牌素材 / 字体 / 配色卡 server actions
// 调用方:LayerTree / PSBrandPanel
// ============================================

import { auth } from '@/auth';
import {
  createBrandAsset, listBrandAssets, deleteBrandAsset,
  createFont, listFonts, deleteFont,
  createPalette, listPalettes, deletePalette,
  type BrandAssetRow, type FontRow, type PaletteRow,
} from '@/lib/db';
import { uploadBrandAsset, uploadFont } from '@/lib/brand-asset-uploader';

async function uid(): Promise<string> {
  const s = await auth();
  if (!s?.user?.id) throw new Error('UNAUTHENTICATED');
  return s.user.id;
}

// ─── Brand Assets ───────────────────────────────

type BrandAssetType = 'logo' | 'logo-mark' | 'photo' | 'texture' | 'illustration' | 'reference';

export async function uploadBrandAssetAction(input: {
  fileBase64: string;
  filename: string;
  mimeHint?: string;
  type?: BrandAssetType;
  name?: string;
  tags?: string[];
}): Promise<BrandAssetRow> {
  const userId = await uid();
  const result = await uploadBrandAsset({
    fileBase64: input.fileBase64,
    filename: input.filename,
    mimeHint: input.mimeHint,
    type: input.type,
  });
  return await createBrandAsset(userId, {
    type: input.type ?? 'reference',
    name: input.name ?? input.filename,
    format: result.format,
    filename: result.filename,
    width: result.width ?? null,
    height: result.height ?? null,
    bytes: result.bytes ?? null,
    svgData: result.svgData ?? null,
    originalFilename: result.originalFilename ?? null,
    tags: input.tags ? JSON.stringify(input.tags) : null,
  });
}

export async function listBrandAssetsAction(type?: string): Promise<BrandAssetRow[]> {
  const userId = await uid();
  return listBrandAssets(userId, type);
}

export async function deleteBrandAssetAction(id: number): Promise<void> {
  const userId = await uid();
  await deleteBrandAsset(id, userId);
}

// ─── Fonts ──────────────────────────────────────

export async function uploadFontAction(input: {
  fileBase64: string;
  filename: string;
  weight?: number;
  style?: string;
}): Promise<FontRow> {
  const userId = await uid();
  const result = await uploadFont({
    fileBase64: input.fileBase64,
    filename: input.filename,
  });
  return createFont(userId, {
    family: result.family,
    format: result.format,
    filename: result.filename,
    bytes: result.bytes,
    weight: input.weight ?? 400,
    style: input.style ?? 'normal',
    preview: null,
  });
}

export async function listFontsAction(): Promise<FontRow[]> {
  const userId = await uid();
  return listFonts(userId);
}

export async function deleteFontAction(id: number): Promise<void> {
  const userId = await uid();
  await deleteFont(id, userId);
}

// ─── Palettes ───────────────────────────────────

export async function createPaletteAction(name: string, colors: string[], source?: string): Promise<PaletteRow> {
  const userId = await uid();
  return createPalette(userId, name, colors, source);
}

export async function listPalettesAction(): Promise<PaletteRow[]> {
  const userId = await uid();
  return listPalettes(userId);
}

export async function deletePaletteAction(id: number): Promise<void> {
  const userId = await uid();
  await deletePalette(id, userId);
}

/** 从图片提取主色(server 端用 sharp 提取主调) */
export async function extractPaletteFromImageAction(imageDataUri: string, k = 5): Promise<string[]> {
  await uid();
  const sharp = (await import('sharp')).default;
  const m = imageDataUri.match(/^data:[^;]+;base64,(.+)$/);
  const buf = Buffer.from(m ? m[1] : imageDataUri, 'base64');

  // 缩到 64x64,统计 RGB → 简单聚类
  const tiny = await sharp(buf).resize(64, 64, { fit: 'inside' }).raw().removeAlpha().toBuffer();
  const counts = new Map<string, number>();
  for (let i = 0; i < tiny.length; i += 3) {
    // 量化到 8x8x8 (256 色) 桶
    const r = tiny[i] >> 5;
    const g = tiny[i + 1] >> 5;
    const b = tiny[i + 2] >> 5;
    const key = `${r},${g},${b}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, k);
  return sorted.map(([key]) => {
    const [r, g, b] = key.split(',').map(Number);
    const R = (r << 5) | 0x10;
    const G = (g << 5) | 0x10;
    const B = (b << 5) | 0x10;
    return `#${R.toString(16).padStart(2, '0')}${G.toString(16).padStart(2, '0')}${B.toString(16).padStart(2, '0')}`.toUpperCase();
  });
}
