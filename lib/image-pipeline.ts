// ============================================
// image-pipeline (M2.1) — 图片持久化 + 三层级生成
// 主要 API:
//   - persistImage(dataUri, opts) → 落盘 WebP/JPEG/AVIF + thumb/preview + 返回 metadata
//   - readImageBuffer(filename) → 读原始 buffer(任意格式)
//   - getThumbBuffer(filename) → 256px webp(按需生成 + 缓存)
//   - getPreviewBuffer(filename) → 1024px webp(按需生成 + 缓存,给 AI 输入用)
// ============================================

import 'server-only';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const IMAGES_DIR = path.join(DATA_ROOT, 'images');
const THUMBS_DIR = path.join(DATA_ROOT, 'images', 'thumbs');
const PREVIEWS_DIR = path.join(DATA_ROOT, 'images', 'previews');

for (const d of [IMAGES_DIR, THUMBS_DIR, PREVIEWS_DIR]) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

const THUMB_DIM = 256;
const PREVIEW_DIM = 1024;
const DEFAULT_QUALITY = 85;
const DEFAULT_FORMAT: 'webp' | 'jpeg' | 'avif' = 'webp';

export interface PersistOptions {
  format?: 'webp' | 'jpeg' | 'avif';
  quality?: number;
  maxDimension?: number;
  generateThumbnail?: boolean;
  generatePreview?: boolean;
}

export interface PersistResult {
  filename: string;            // 主文件名(不含目录)
  width: number;
  height: number;
  bytes: number;
  format: string;
  thumbnailFilename?: string;
  previewFilename?: string;
}

function genId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

function dataUriToBuffer(dataUri: string): Buffer {
  const m = dataUri.match(/^data:[^;]+;base64,(.+)$/);
  if (m) return Buffer.from(m[1], 'base64');
  // 不是 data URI 就当纯 base64
  return Buffer.from(dataUri, 'base64');
}

function ensureExt(format: 'webp' | 'jpeg' | 'avif'): string {
  return format === 'jpeg' ? 'jpg' : format;
}

/**
 * 把 dataURI 写盘成压缩格式 + 顺便产 thumb / preview
 */
export async function persistImage(
  dataUri: string,
  opts: PersistOptions = {},
): Promise<PersistResult> {
  const format = opts.format ?? DEFAULT_FORMAT;
  const quality = opts.quality ?? DEFAULT_QUALITY;
  const maxDim = opts.maxDimension ?? 4096;
  const wantThumb = opts.generateThumbnail !== false;
  const wantPreview = opts.generatePreview !== false;

  const buffer = dataUriToBuffer(dataUri);
  const id = genId();
  const ext = ensureExt(format);
  const filename = `${id}.${ext}`;

  // 主文件:可能 resize 到 maxDim,然后用目标格式压缩
  let pipeline = sharp(buffer).rotate();  // 自动 EXIF orientation 修正
  const meta = await pipeline.metadata();
  let { width = 0, height = 0 } = meta;
  if (width > maxDim || height > maxDim) {
    pipeline = pipeline.resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true });
    if (width >= height) { height = Math.round(height * (maxDim / width)); width = maxDim; }
    else { width = Math.round(width * (maxDim / height)); height = maxDim; }
  }
  if (format === 'webp') pipeline = pipeline.webp({ quality });
  else if (format === 'jpeg') pipeline = pipeline.jpeg({ quality });
  else pipeline = pipeline.avif({ quality });

  const out = await pipeline.toBuffer();
  fs.writeFileSync(path.join(IMAGES_DIR, filename), out);

  const result: PersistResult = {
    filename,
    width,
    height,
    bytes: out.length,
    format,
  };

  // thumb (256px webp@80)
  if (wantThumb) {
    const thumbBuf = await sharp(buffer)
      .rotate()
      .resize(THUMB_DIM, THUMB_DIM, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const thumbName = `${id}.webp`;
    fs.writeFileSync(path.join(THUMBS_DIR, thumbName), thumbBuf);
    result.thumbnailFilename = thumbName;
  }

  // preview (1024px webp@85),给 AI 输入用,直接砍 75% input token
  if (wantPreview && (width > PREVIEW_DIM || height > PREVIEW_DIM)) {
    const previewBuf = await sharp(buffer)
      .rotate()
      .resize(PREVIEW_DIM, PREVIEW_DIM, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const previewName = `${id}.webp`;
    fs.writeFileSync(path.join(PREVIEWS_DIR, previewName), previewBuf);
    result.previewFilename = previewName;
  }

  return result;
}

// ─── 读取 ───────────────────────────────────────

export function getImageFilePath(filename: string): string {
  return path.join(IMAGES_DIR, filename);
}

export function readImageBuffer(filename: string): Buffer | null {
  const p = path.join(IMAGES_DIR, filename);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p);
}

/** 取 thumb buffer,不存在则按需生成 */
export async function getThumbBuffer(filename: string): Promise<Buffer | null> {
  const id = filename.split('.')[0];
  const thumbPath = path.join(THUMBS_DIR, `${id}.webp`);
  if (fs.existsSync(thumbPath)) return fs.readFileSync(thumbPath);

  const orig = readImageBuffer(filename);
  if (!orig) return null;

  const buf = await sharp(orig)
    .rotate()
    .resize(THUMB_DIM, THUMB_DIM, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  fs.writeFileSync(thumbPath, buf);
  return buf;
}

/** 取 preview buffer,不存在则按需生成。给 AI 输入用 */
export async function getPreviewBuffer(filename: string): Promise<Buffer | null> {
  const id = filename.split('.')[0];
  const previewPath = path.join(PREVIEWS_DIR, `${id}.webp`);
  if (fs.existsSync(previewPath)) return fs.readFileSync(previewPath);

  const orig = readImageBuffer(filename);
  if (!orig) return null;

  // 如果原图已经 ≤ preview dim,就直接 returnoriginal as webp
  const meta = await sharp(orig).metadata();
  if ((meta.width ?? 0) <= PREVIEW_DIM && (meta.height ?? 0) <= PREVIEW_DIM) {
    return orig;
  }

  const buf = await sharp(orig)
    .rotate()
    .resize(PREVIEW_DIM, PREVIEW_DIM, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
  fs.writeFileSync(previewPath, buf);
  return buf;
}

/** 删除主文件 + 关联的 thumb/preview */
export function deleteImageAll(filename: string): void {
  const id = filename.split('.')[0];
  for (const p of [
    path.join(IMAGES_DIR, filename),
    path.join(THUMBS_DIR, `${id}.webp`),
    path.join(PREVIEWS_DIR, `${id}.webp`),
  ]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

/** 获取主文件大小(字节) */
export function getImageFileSize(filename: string): number {
  const p = path.join(IMAGES_DIR, filename);
  if (!fs.existsSync(p)) return 0;
  return fs.statSync(p).size;
}

/** 把任意 image filename 或 data URI 统一变成 base64 data URI(给 AI 用) */
export async function toAiInputDataUri(filenameOrDataUri: string): Promise<string | null> {
  if (filenameOrDataUri.startsWith('data:')) return filenameOrDataUri;

  // 优先用 preview 版,小很多
  const fname = filenameOrDataUri.startsWith('/api/images/')
    ? filenameOrDataUri.replace('/api/images/', '')
    : filenameOrDataUri;

  const buf = await getPreviewBuffer(fname);
  if (!buf) return null;
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

// ─── content-type 工具 ──────────────────────────

export function mimeForFile(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'webp': return 'image/webp';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'png': return 'image/png';
    case 'avif': return 'image/avif';
    case 'gif': return 'image/gif';
    case 'svg': return 'image/svg+xml';
    default: return 'application/octet-stream';
  }
}
