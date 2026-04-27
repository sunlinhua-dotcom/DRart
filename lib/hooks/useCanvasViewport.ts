'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Viewport {
  x: number;   // world origin offset x (screen px)
  y: number;   // world origin offset y (screen px)
  scale: number;
}

export interface CanvasViewportAPI {
  /** current viewport (reactive) */
  viewport: Viewport;
  /** mutable ref (read-only) — stable reference, prefer this inside imperative handlers */
  viewportRef: React.MutableRefObject<Viewport>;
  /** imperative updaters */
  setPan: (x: number, y: number) => void;
  zoomAt: (anchorX: number, anchorY: number, factor: number) => void;
  setZoom: (scale: number) => void;
  fitToContent: (contentW: number, contentH: number, pad?: number) => void;
  /** coordinate conversion */
  worldToScreen: (wx: number, wy: number) => { x: number; y: number };
  screenToWorld: (sx: number, sy: number) => { x: number; y: number };
}

interface Options {
  minScale?: number;
  maxScale?: number;
  /** 初次加载时要 fit 的内容尺寸（可后续改） */
  initialContentSize?: { width: number; height: number };
  /** whether to bind pan (space + drag / middle-drag) and wheel zoom on the container */
  enablePanZoom?: boolean;
  /** 是否在 Mark 模式下禁用拖拽（只允许空格拖） */
  markModeRef?: React.RefObject<boolean>;
  /** 读取空格键按下状态（可选） */
  spaceHeldRef?: React.RefObject<boolean>;
}

/**
 * useCanvasViewport — 抽离自 SmartCanvas 的 pan/zoom/fit 逻辑。
 * 暴露 `worldToScreen` / `screenToWorld` 为未来统一坐标系打基础。
 *
 * 使用：
 *   const container = useRef<HTMLDivElement>(null);
 *   const vp = useCanvasViewport(container, { initialContentSize: { width: 1024, height: 1024 } });
 *   // vp.viewport / vp.zoomAt / vp.setPan ...
 */
export function useCanvasViewport(
  containerRef: React.RefObject<HTMLElement | null>,
  opts: Options = {},
): CanvasViewportAPI {
  const { minScale = 0.2, maxScale = 3, enablePanZoom = true, markModeRef, spaceHeldRef } = opts;

  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, scale: 1 });
  // ref 随 viewport 同步（在 effect 中更新，避免 render 期 mutate ref 的 React 19 警告）
  const viewportRef = useRef<Viewport>(viewport);
  useEffect(() => { viewportRef.current = viewport; }, [viewport]);

  const contentSizeRef = useRef<{ width: number; height: number } | null>(
    opts.initialContentSize || null,
  );

  const setPan = useCallback((x: number, y: number) => {
    setViewport(v => ({ ...v, x, y }));
  }, []);
  const setZoom = useCallback((scale: number) => {
    setViewport(v => ({ ...v, scale: Math.max(minScale, Math.min(maxScale, scale)) }));
  }, [minScale, maxScale]);

  const zoomAt = useCallback((anchorX: number, anchorY: number, factor: number) => {
    setViewport(prev => {
      const next = Math.max(minScale, Math.min(maxScale, prev.scale * factor));
      if (next === prev.scale) return prev;
      const k = next / prev.scale;
      return {
        x: anchorX - (anchorX - prev.x) * k,
        y: anchorY - (anchorY - prev.y) * k,
        scale: next,
      };
    });
  }, [minScale, maxScale]);

  const fitToContent = useCallback((contentW: number, contentH: number, pad = 0.85) => {
    const container = containerRef.current;
    if (!container) return;
    contentSizeRef.current = { width: contentW, height: contentH };
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (cw === 0 || ch === 0) return;
    const fitScale = Math.min(cw / contentW, ch / contentH, 1) * pad;
    setViewport({
      x: (cw - contentW * fitScale) / 2,
      y: (ch - contentH * fitScale) / 2,
      scale: fitScale,
    });
  }, [containerRef]);

  const worldToScreen = useCallback((wx: number, wy: number) => {
    const { x, y, scale } = viewportRef.current;
    return { x: x + wx * scale, y: y + wy * scale };
  }, []);
  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { x, y, scale } = viewportRef.current;
    return { x: (sx - x) / scale, y: (sy - y) / scale };
  }, []);

  // 滚轮缩放（锚点 = 鼠标所在）
  useEffect(() => {
    if (!enablePanZoom) return;
    const container = containerRef.current;
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      zoomAt(anchorX, anchorY, factor);
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [enablePanZoom, zoomAt, containerRef]);

  // Pan — 仅当 enablePanZoom；Mark 模式下需要空格键（从 markModeRef/spaceHeldRef 读）
  useEffect(() => {
    if (!enablePanZoom) return;
    const container = containerRef.current;
    if (!container) return;
    let dragging = false;
    let startX = 0, startY = 0, startVX = 0, startVY = 0;

    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-pin-marker]')) return;
      if ((e.target as HTMLElement).closest('[data-edit-panel]')) return;
      if ((e.target as HTMLElement).closest('[data-toolbar]')) return;
      if (markModeRef?.current && !spaceHeldRef?.current) return;
      dragging = true;
      startX = e.clientX; startY = e.clientY;
      startVX = viewportRef.current.x;
      startVY = viewportRef.current.y;
      container.style.cursor = 'grabbing';
    };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      setPan(startVX + (e.clientX - startX), startVY + (e.clientY - startY));
    };
    const onUp = () => {
      dragging = false;
      container.style.cursor = markModeRef?.current
        ? (spaceHeldRef?.current ? 'grab' : 'crosshair')
        : 'default';
    };
    container.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      container.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [enablePanZoom, setPan, containerRef, markModeRef, spaceHeldRef]);

  // ResizeObserver — 容器大小变了就 re-fit 内容
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let lastW = container.clientWidth;
    let lastH = container.clientHeight;
    const ro = new ResizeObserver(() => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (Math.abs(cw - lastW) < 2 && Math.abs(ch - lastH) < 2) return;
      lastW = cw; lastH = ch;
      const cs = contentSizeRef.current;
      if (cs) fitToContent(cs.width, cs.height);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [containerRef, fitToContent]);

  return {
    viewport,
    viewportRef,
    setPan,
    zoomAt,
    setZoom,
    fitToContent,
    worldToScreen,
    screenToWorld,
  };
}
