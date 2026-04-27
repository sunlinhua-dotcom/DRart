'use client';

import { useEffect, useRef, useMemo } from 'react';
import { renderMaskOverlay } from '@/lib/mask-compositor';

interface Props {
  maskData: Uint8Array;
  maskWidth: number;
  maskHeight: number;
  color?: string;
  active?: boolean;
}

/**
 * SAM 分割 mask 的半透明覆盖层。
 * 修复 P1-#9：原来的 `<canvas ref={(el)=>ctx.drawImage(...)}>` 在渲染期直接操作 DOM，
 * 与 React 渲染管线竞争。现在改为在 useEffect 里绘制 + 用 memo 缓存 overlay canvas，
 * 只有 mask 真变了才重绘。
 */
export default function MaskOverlay({ maskData, maskWidth, maskHeight, color = 'rgba(255, 50, 50, 0.45)', active }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 预渲染的离屏 canvas — 用 maskData 的身份做缓存 key
  const offscreen = useMemo(
    () => renderMaskOverlay({ data: maskData, width: maskWidth, height: maskHeight }, maskWidth, maskHeight, color),
    [maskData, maskWidth, maskHeight, color],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    el.width = offscreen.width;
    el.height = offscreen.height;
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.drawImage(offscreen, 0, 0);
    }
  }, [offscreen]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute', left: 0, top: 0,
        width: '100%', height: '100%',
        pointerEvents: 'none',
        zIndex: 4,
        opacity: active ? 1 : 0.3,
        transition: 'opacity 0.2s',
      }}
    />
  );
}
