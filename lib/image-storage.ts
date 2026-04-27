// ============================================
// image-storage.ts (M2.3)
// 兼容旧 API 入口,转走 image-pipeline 实现压缩持久化
// 老消费者(db.ts / actions/*)无感切换
// ============================================

import 'server-only';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  persistImage,
  readImageBuffer,
  deleteImageAll,
  getImageFileSize as pipeGetSize,
} from './image-pipeline';

const IMAGES_DIR = path.resolve(process.cwd(), 'data', 'images');

/**
 * 兼容旧签名 — 同步调用,但内部调 sharp(异步)
 * 旧消费者大量使用,改全部签名风险大,这里用同步桥接(sync I/O 即可)
 *
 * 新代码请直接用 image-pipeline.persistImage()
 */
export function saveImageToFile(imageData: string): string {
  // 旧 API 同步,但 sharp 是异步。这里改用一个简单的同步实现:
  // 1. base64 → buffer
  // 2. fs.writeFileSync 落盘 png/jpg
  // M2.4 之后会推动调用方改异步,目前先保持同步
  const matches = imageData.match(/^data:image\/([\w+]+);base64,(.+)$/);
  let ext = 'png';
  let buffer: Buffer;
  if (matches) {
    ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
    buffer = Buffer.from(matches[2], 'base64');
  } else {
    buffer = Buffer.from(imageData, 'base64');
  }
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const filename = `${id}.${ext}`;
  if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });
  fs.writeFileSync(path.join(IMAGES_DIR, filename), buffer);
  return filename;
}

/**
 * 异步增强版:用 sharp 把图压成 webp(默认)+ 落 thumb/preview
 * 推荐新代码直接用此函数
 */
export async function saveImageOptimized(imageData: string): Promise<{
  filename: string;
  thumbnailFilename?: string;
  previewFilename?: string;
  bytes: number;
  width: number;
  height: number;
}> {
  return persistImage(imageData);
}

export function getImageFilePath(filename: string): string {
  return path.join(IMAGES_DIR, filename);
}

export function readImageAsDataUri(filename: string): string | null {
  const buf = readImageBuffer(filename);
  if (!buf) return null;
  const ext = path.extname(filename).slice(1).toLowerCase();
  const mime =
    ext === 'jpg' ? 'image/jpeg' :
    ext === 'webp' ? 'image/webp' :
    ext === 'avif' ? 'image/avif' :
    `image/${ext || 'png'}`;
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export function deleteImageFile(filename: string): void {
  deleteImageAll(filename);
}

export function getImageFileSize(filename: string): number {
  return pipeGetSize(filename);
}

/**
 * 把 imageData(base64)或 filename 统一转成可前端展示的 URL
 * - data: 开头 → 直接返回(组件直接 src=)
 * - 文件名 → /api/images/{filename}
 */
export function toImageUrl(filenameOrData: string): string {
  if (filenameOrData.startsWith('data:')) return filenameOrData;
  return `/api/images/${filenameOrData}`;
}

/** 同上,但带 ?size=thumb,适合列表 */
export function toThumbUrl(filenameOrData: string): string {
  if (filenameOrData.startsWith('data:')) return filenameOrData;
  return `/api/images/${filenameOrData}?size=thumb`;
}
