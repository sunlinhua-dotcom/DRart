// Alpha 合成 — 把 inpaint 结果按 mask 完美贴回原图
// 用途:Inpaint API 返回整张图,我们只想把 mask 区域换上、其他像素保留原图,避免模型「整张重画」漂移。

export interface CompositeOptions {
  /** 边缘羽化半径(像素),让 mask 边缘过渡自然。默认 2 */
  feather?: number;
  /** 输出 mime,默认 image/png */
  mime?: string;
  /** JPEG 输出质量 */
  quality?: number;
}

/**
 * 把 inpaint 输出的图按 mask 与原图合成:
 * - mask 白色区域:用 inpaint 输出
 * - mask 黑色区域:保留原图
 * - 边缘羽化避免硬切边
 *
 * @param originalImage 原图(base64 dataURL 或 URL)
 * @param inpaintImage  Inpaint 结果(同上)
 * @param maskImage     Mask 灰度图(白=编辑,黑=保留)
 * @returns 合成后的 base64 dataURL
 */
export async function applyPerfectCompositing(
  originalImage: string | HTMLImageElement | HTMLCanvasElement,
  inpaintImage: string | HTMLImageElement | HTMLCanvasElement,
  maskImage: string | HTMLImageElement | HTMLCanvasElement,
  options: CompositeOptions = {},
): Promise<string> {
  if (typeof document === 'undefined') {
    return typeof inpaintImage === 'string' ? inpaintImage : '';
  }

  const orig = await loadImageOrCanvas(originalImage);
  const ipa = await loadImageOrCanvas(inpaintImage);
  const msk = await loadImageOrCanvas(maskImage);
  if (!orig || !ipa || !msk) {
    return typeof inpaintImage === 'string' ? inpaintImage : '';
  }

  const W = sourceWidth(orig);
  const H = sourceHeight(orig);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  // 1. 先画原图作底
  ctx.drawImage(orig, 0, 0, W, H);
  const base = ctx.getImageData(0, 0, W, H);

  // 2. 画 inpaint 结果到临时 canvas
  const ipaCanvas = document.createElement('canvas');
  ipaCanvas.width = W; ipaCanvas.height = H;
  ipaCanvas.getContext('2d')!.drawImage(ipa, 0, 0, W, H);
  const ipaData = ipaCanvas.getContext('2d')!.getImageData(0, 0, W, H);

  // 3. 画 mask 到临时 canvas(灰度)
  const mskCanvas = document.createElement('canvas');
  mskCanvas.width = W; mskCanvas.height = H;
  mskCanvas.getContext('2d')!.drawImage(msk, 0, 0, W, H);
  const mskData = mskCanvas.getContext('2d')!.getImageData(0, 0, W, H);

  // 4. 像素级合成:alpha = mask 亮度
  const feather = Math.max(0, options.feather ?? 2);
  for (let i = 0; i < base.data.length; i += 4) {
    let m = (mskData.data[i] + mskData.data[i + 1] + mskData.data[i + 2]) / 3 / 255;
    // 简单的 contrast 增强 + clip,等价低成本羽化(精细羽化需要做距离场,这里取 sigmoid)
    if (feather > 0) {
      m = clamp(0.5 + (m - 0.5) * (4 / Math.max(1, feather)), 0, 1);
    } else {
      m = m > 0.5 ? 1 : 0;
    }
    base.data[i]     = lerp(base.data[i],     ipaData.data[i],     m);
    base.data[i + 1] = lerp(base.data[i + 1], ipaData.data[i + 1], m);
    base.data[i + 2] = lerp(base.data[i + 2], ipaData.data[i + 2], m);
    // alpha 保持 255
  }
  ctx.putImageData(base, 0, 0);

  return canvas.toDataURL(options.mime || 'image/png', options.quality ?? 0.92);
}

// ─── helpers ──────────────────────────────────────

function lerp(a: number, b: number, t: number): number {
  return Math.round(a * (1 - t) + b * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

type ImgOrCanvas = HTMLImageElement | HTMLCanvasElement;

function sourceWidth(s: ImgOrCanvas): number {
  return s instanceof HTMLCanvasElement ? s.width : s.naturalWidth;
}
function sourceHeight(s: ImgOrCanvas): number {
  return s instanceof HTMLCanvasElement ? s.height : s.naturalHeight;
}

async function loadImageOrCanvas(
  src: string | HTMLImageElement | HTMLCanvasElement,
): Promise<ImgOrCanvas | null> {
  if (typeof src !== 'string') return src;
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
