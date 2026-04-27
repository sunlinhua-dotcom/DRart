// Mask 合成工具 — Mark Pin / SAM 分割结果的多 mask 合并 + 渲染
// 浏览器端 canvas API,无服务端依赖。
//
// MaskItem 是 SAM Worker 输出的原始 alpha 位图:Uint8Array(每像素 0/255 或 0-255)。
// width × height 决定数据布局,长度应为 width * height。

export interface MaskItem {
  /** 单通道 alpha 位图,长度 = width * height */
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * 把单个 MaskItem 渲染成半透明高亮 canvas(同步)。
 * - 白(255)区域 → 半透明 color
 * - 黑(0)区域   → 完全透明
 *
 * 返回:HTMLCanvasElement,可直接 drawImage 到目标画布。
 */
export function renderMaskOverlay(
  mask: MaskItem,
  width: number,
  height: number,
  color = 'rgba(38,128,235,0.45)',
): HTMLCanvasElement {
  const canvas = typeof document !== 'undefined'
    ? document.createElement('canvas')
    : ({ width, height, getContext: () => null } as unknown as HTMLCanvasElement);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const c = parseRgba(color);
  // 把 mask 数据画进 ImageData(支持 mask 尺寸 ≠ canvas 尺寸:用最近邻缩放)
  const img = ctx.createImageData(width, height);
  const sx = mask.width / width;
  const sy = mask.height / height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcIdx = Math.floor(y * sy) * mask.width + Math.floor(x * sx);
      const v = mask.data[srcIdx] || 0;
      const dst = (y * width + x) * 4;
      if (v > 128) {
        img.data[dst] = c.r;
        img.data[dst + 1] = c.g;
        img.data[dst + 2] = c.b;
        img.data[dst + 3] = Math.round(c.a * 255);
      } else {
        img.data[dst + 3] = 0;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 把多个 MaskItem 合并成一张「编辑区蒙版」(并集),返回同步 HTMLCanvasElement。
 * 白色区域 = 任意 mask 标记的编辑范围。
 * 调用方可以再调用 `canvasToBase64(c)` 取 dataURL。
 */
export function mergeMasks(
  masks: MaskItem[],
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  if (!masks || masks.length === 0) return canvas;

  const out = ctx.getImageData(0, 0, width, height);
  for (const mask of masks) {
    const sx = mask.width / width;
    const sy = mask.height / height;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const srcIdx = Math.floor(y * sy) * mask.width + Math.floor(x * sx);
        const v = mask.data[srcIdx] || 0;
        if (v > 128) {
          const dst = (y * width + x) * 4;
          out.data[dst] = 255;
          out.data[dst + 1] = 255;
          out.data[dst + 2] = 255;
          out.data[dst + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/** 把任意 canvas 转为 base64 dataURL */
export function canvasToBase64(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92): string {
  return canvas.toDataURL(mime, quality);
}

// ─── helpers ──────────────────────────────────────

function blankMask(width: number, height: number, fill: string): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, width, height);
  return canvas.toDataURL('image/png');
}

function parseRgba(s: string): { r: number; g: number; b: number; a: number } {
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] ? +m[4] : 1 };
  return { r: 38, g: 128, b: 235, a: 0.45 };
}
