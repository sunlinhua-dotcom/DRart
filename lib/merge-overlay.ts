// 把 canvas overlays(logo / sticker / 上传素材)烤进底图,产出一张合成图
// 用途:在调用「带参考图的生图」前,把用户拖在画布上的素材合并进去,
//      让模型看到完整的场景而不是空底图。

import type { CanvasOverlay } from '@/lib/store';

/**
 * 把 overlays 按相对坐标叠加到底图上,返回 base64 dataURL。
 *
 * @param baseImage 底图(base64 或 URL)
 * @param overlays  画布上的 overlay 数组(rx/ry/rw/rh 都是 0~1 相对值)
 * @param outMime   输出格式,默认 image/png
 */
export async function mergeOverlaysToImage(
  baseImage: string,
  overlays: CanvasOverlay[],
  outMime = 'image/png',
): Promise<string> {
  if (typeof document === 'undefined') return baseImage;
  if (!overlays || overlays.length === 0) return baseImage;

  const base = await loadImage(baseImage);
  if (!base) return baseImage;

  const W = base.naturalWidth;
  const H = base.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(base, 0, 0, W, H);

  // 按 visible=true 顺序烤入
  for (const ov of overlays) {
    if (!ov.visible) continue;
    const img = await loadImage(ov.imageData);
    if (!img) continue;

    const cx = ov.rx * W;
    const cy = ov.ry * H;
    const w = ov.rw * W;
    const h = ov.rh * H;

    ctx.save();
    ctx.translate(cx + w / 2, cy + h / 2);
    if (ov.rotation) ctx.rotate((ov.rotation * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  return canvas.toDataURL(outMime, 0.92);
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
