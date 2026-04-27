// ============================================
// resolveImageData — 把 imageData 统一规整成 base64 data URI
// ============================================
// 起因：图片存到文件后，store 里 canvasImage 等可能是
//   - "data:image/xxx;base64,...."（base64 data URI）
//   - "/api/images/xxxxx.png"（API URL）
// 但 Gemini 接口必须收 base64，所有 AI server action 都需要先把 URL 还原。
// ============================================

import 'server-only';
import fs from 'fs';
import path from 'path';
import { getPreviewBuffer } from './image-pipeline';

const IMAGES_DIR = path.resolve(process.cwd(), 'data', 'images');

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

// M2.4: 给 AI 的图先 resize 到 preview(1024px webp)再发,直接砍 ~75% input token
// preview 不存在时按需生成并缓存,二次使用免费
const USE_PREVIEW_FOR_AI = process.env.NO_AI_INPUT_OPTIM !== '1';

/**
 * 把任意形式的图片来源还原成 data URI 形式（data:image/xxx;base64,...）
 * 不抛错；若解析失败返回原值（让上层调 API 时自然失败带出错误信息）。
 *
 * 支持来源：
 *   - data:image/...;base64,XXX        → 原样返回
 *   - /api/images/foo.png              → 读 data/images/foo.png 转 base64
 *   - http(s)://.../foo.png            → fetch 后转 base64
 */
/**
 * 用户直接上传的大图(>1MB data URI)会让 server action body 撑大、Gemini token 暴涨。
 * 这里 server-side resize 到 1024px webp(同 preview 标准),压缩比 ~10×。
 */
async function compressLargeDataUri(dataUri: string): Promise<string> {
  if (dataUri.length < 1_400_000) return dataUri;  // < ~1MB,不动
  try {
    const m = dataUri.match(/^data:[^;]+;base64,(.+)$/);
    if (!m) return dataUri;
    const sharp = (await import('sharp')).default;
    const buf = Buffer.from(m[1], 'base64');
    const out = await sharp(buf)
      .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    return `data:image/webp;base64,${out.toString('base64')}`;
  } catch {
    return dataUri;
  }
}

export async function resolveImageData(input: string | undefined | null): Promise<string> {
  if (!input) return '';

  // 已是 data URI — 大图 server-side 压缩到 1024px webp,避免 token 爆炸
  if (input.startsWith('data:')) return await compressLargeDataUri(input);

  // 本地文件 URL —— 直接读盘
  if (input.startsWith('/api/images/')) {
    const filename = path.basename(input).split('?')[0];
    if (USE_PREVIEW_FOR_AI) {
      // 优先用 1024px webp preview,token 直接降 ~75%
      const previewBuf = await getPreviewBuffer(filename);
      if (previewBuf) {
        return `data:image/webp;base64,${previewBuf.toString('base64')}`;
      }
    }
    const filepath = path.join(IMAGES_DIR, filename);
    if (!fs.existsSync(filepath)) return input;
    const buffer = fs.readFileSync(filepath);
    const ext = path.extname(filename).slice(1).toLowerCase();
    const mime = MIME_MAP[ext] || 'image/png';
    return `data:${mime};base64,${buffer.toString('base64')}`;
  }

  // 远程 URL —— fetch
  if (input.startsWith('http://') || input.startsWith('https://')) {
    try {
      const res = await fetch(input);
      if (!res.ok) return input;
      const buf = Buffer.from(await res.arrayBuffer());
      const ct = res.headers.get('content-type') || 'image/png';
      return `data:${ct};base64,${buf.toString('base64')}`;
    } catch {
      return input;
    }
  }

  // 假定是裸 base64
  if (/^[A-Za-z0-9+/=]+$/.test(input.slice(0, 100))) {
    return `data:image/png;base64,${input}`;
  }

  return input;
}

/** 数组版本（参考图列表常见） */
export async function resolveImageDataMany(inputs: (string | undefined | null)[] | undefined): Promise<string[]> {
  if (!inputs || inputs.length === 0) return [];
  return Promise.all(inputs.map(resolveImageData));
}
