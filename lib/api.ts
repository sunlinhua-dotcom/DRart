// ⚠️ STUB — 此文件原版在恢复时丢失。
// 已基于其它组件的用法补出最小可用版本，但具体业务（agent steps、prompt 增强、确切的 aspect ratio 列表）需要从原版恢复。

/* eslint-disable @typescript-eslint/no-explicit-any */

// ─── ASPECT_RATIOS ────────────────────────────────
// AspectRatioSelector / settings/page 都按 r.value / r.w / r.h / r.label / r.group 访问。
// 这里给出 Nano Banana 2 原生支持的比例清单作为默认。
export const ASPECT_RATIOS: any[] = [
  { value: '1:1',  label: '1:1 方形',  w: 1024, h: 1024, group: 'square',    pixelHint: '1024×1024', platform: '通用' },
  { value: '4:3',  label: '4:3 横',    w: 1280, h: 960,  group: 'landscape', pixelHint: '1280×960',  platform: '通用' },
  { value: '3:4',  label: '3:4 竖',    w: 960,  h: 1280, group: 'portrait',  pixelHint: '960×1280',  platform: '通用' },
  { value: '16:9', label: '16:9 宽屏', w: 1792, h: 1024, group: 'landscape', pixelHint: '1792×1024', platform: '通用' },
  { value: '9:16', label: '9:16 竖屏', w: 1024, h: 1792, group: 'portrait',  pixelHint: '1024×1792', platform: '通用' },
  { value: '3:2',  label: '3:2',       w: 1536, h: 1024, group: 'landscape', pixelHint: '1536×1024', platform: '通用' },
  { value: '2:3',  label: '2:3',       w: 1024, h: 1536, group: 'portrait',  pixelHint: '1024×1536', platform: '通用' },
];

export const ASPECT_RATIO_GROUPS: any[] = [
  { key: 'square',    label: '方形' },
  { key: 'landscape', label: '横向' },
  { key: 'portrait',  label: '纵向' },
];

// ─── 业务工具函数（stub） ──────────────────────────
export const createAgentSteps: any = (...args: unknown[]) => { void args; return []; };

export const enhancePromptWithTag: any = (prompt: string, _tag?: string) => prompt;

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error || new Error('FileReader 失败'));
    reader.readAsDataURL(file);
  });
}

/**
 * 把 aspectRatio 字符串映射到默认像素宽高(同步)。
 * 调用方:`const dims = getImageDimensions('1:1')` → { width, height }
 */
export function getImageDimensions(aspectRatio: string): { width: number; height: number } {
  const match = ASPECT_RATIOS.find(r => r.value === aspectRatio);
  if (match) return { width: match.w, height: match.h };
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(aspectRatio || '');
  if (m) {
    const wR = parseFloat(m[1]);
    const hR = parseFloat(m[2]);
    const base = 1024;
    if (wR >= hR) return { width: base, height: Math.round(base * hR / wR) };
    return { width: Math.round(base * wR / hR), height: base };
  }
  return { width: 1024, height: 1024 };
}

/** 异步版本:从图片 src 读取真实尺寸(用于上传图片读尺寸) */
export async function getImageDimensionsFromSrc(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve({ width: 1024, height: 1024 });
    const img = new window.Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1024, height: 1024 });
    img.src = src;
  });
}
