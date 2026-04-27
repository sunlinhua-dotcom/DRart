'use client';

// 本文件大量 useEffect/useCallback 依赖了 Zustand 的 setter（setMarkPins / setActivePin 等），
// 它们身份在整个 store 生命周期内稳定，把它们写进依赖数组也无收益且会噪音。
// 因此对这些行的 react-hooks/exhaustive-deps 关掉假阳性提示。
/* eslint-disable react-hooks/exhaustive-deps */

import { useRef, useEffect, useState, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore, isRegionPin, type MarkPin, type TextOverlay } from '@/lib/store';
import { markEditAction, type MarkedElement } from '@/app/actions/mark-edit';
import { identifyObjectAction } from '@/app/actions/identify-object';
import { generateImageAction } from '@/app/actions/generate';
import { ocrDetectAction } from '@/app/actions/ocr-detect';
import { backgroundAction } from '@/app/actions/background';
import { useWorkflowStore } from '@/lib/workflow-store';
import { recordUsage } from '@/app/actions/db-actions';
import { type MaskItem, mergeMasks, canvasToBase64 } from '@/lib/mask-compositor';
import MaskOverlay from './MaskOverlay';
import { applyPerfectCompositing } from '@/lib/alpha-compositor';
import { mergeOverlaysToImage } from '@/lib/merge-overlay';
import { useSetMarkActions } from './MarkActionsContext';
import BatchStrategySelector from './BatchStrategySelector';
import type { BatchPlan } from '@/lib/batch-strategy';
import { ZoomIn, ZoomOut, RotateCcw, Crosshair, Paintbrush, Plus, MousePointer, Loader2 } from 'lucide-react';

/**
 * Region 模式识别:让 LITE 只看用户标的局部 crop,**不传 thumb**,
 * 避免被全图更显眼的对象分散注意力(造成 box_2d 跑出用户范围)
 */
async function identifyObjectActionForRegion(cropDataUri: string) {
  // 第 4 参数 thumb 传 undefined → identify-object 走 hasContext=false 分支
  return identifyObjectAction(cropDataUri, 0.5, 0.5);
}

/**
 * 智能裁切 + 返回 crop 在原图的物理位置(用于把 LITE 返回的 crop 内 box_2d 转回整图坐标)
 */
interface CropResult {
  crop: string;
  thumb: string;
  cropRx: number;
  cropRy: number;
  /** crop 在整图中的归一化范围,用于把 box_2d 从 crop 局部坐标转回整图坐标 */
  cropBox: { x1: number; y1: number; x2: number; y2: number };
}

function cropAroundPoint(
  dataUri: string, rx: number, ry: number,
  cropSize = 400, thumbSize = 384, quality = 0.7
): Promise<CropResult> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const cx = Math.round(rx * img.width);
      const cy = Math.round(ry * img.height);
      const half = Math.round(cropSize / 2);
      const sw = Math.min(cropSize, img.width);
      const sh = Math.min(cropSize, img.height);
      const sx = Math.max(0, Math.min(cx - half, img.width - sw));
      const sy = Math.max(0, Math.min(cy - half, img.height - sh));
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = sw; cropCanvas.height = sh;
      cropCanvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const cropData = cropCanvas.toDataURL('image/jpeg', quality);

      const cropRx = Math.max(0, Math.min(1, (cx - sx) / sw));
      const cropRy = Math.max(0, Math.min(1, (cy - sy) / sh));

      const scale = Math.min(thumbSize / img.width, thumbSize / img.height, 1);
      const tw = Math.round(img.width * scale);
      const th = Math.round(img.height * scale);
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = tw; thumbCanvas.height = th;
      thumbCanvas.getContext('2d')!.drawImage(img, 0, 0, tw, th);
      const thumbData = thumbCanvas.toDataURL('image/jpeg', 0.5);

      resolve({
        crop: cropData,
        thumb: thumbData,
        cropRx,
        cropRy,
        cropBox: {
          x1: sx / img.width,
          y1: sy / img.height,
          x2: (sx + sw) / img.width,
          y2: (sy + sh) / img.height,
        },
      });
    };
    img.onerror = () => resolve({
      crop: dataUri, thumb: dataUri, cropRx: 0.5, cropRy: 0.5,
      cropBox: { x1: 0, y1: 0, x2: 1, y2: 1 },
    });
    img.src = dataUri;
  });
}

/** 把 LITE 返回的 crop 内 box_2d (0-1000) 转换回整图归一化坐标 (0-1000) */
function box2dCropToFullImage(
  box2dInCrop: [number, number, number, number],
  cropBox: { x1: number; y1: number; x2: number; y2: number },
): [number, number, number, number] {
  const [y1, x1, y2, x2] = box2dInCrop;  // 0-1000 相对 crop
  const cropW = cropBox.x2 - cropBox.x1;
  const cropH = cropBox.y2 - cropBox.y1;
  // crop 内坐标(0-1) → 整图坐标(0-1) → 0-1000
  const fullY1 = (cropBox.y1 + (y1 / 1000) * cropH) * 1000;
  const fullX1 = (cropBox.x1 + (x1 / 1000) * cropW) * 1000;
  const fullY2 = (cropBox.y1 + (y2 / 1000) * cropH) * 1000;
  const fullX2 = (cropBox.x1 + (x2 / 1000) * cropW) * 1000;
  return [fullY1, fullX1, fullY2, fullX2];
}

/** 把 box_2d (0-1000) 跟用户的 region 取交集,不允许跑出用户范围 */
function clampBox2dToRegion(
  box2dFull: [number, number, number, number],
  region: { rx: number; ry: number; rx2: number; ry2: number },
): [number, number, number, number] {
  const [y1, x1, y2, x2] = box2dFull;
  return [
    Math.max(y1, region.ry * 1000),
    Math.max(x1, region.rx * 1000),
    Math.min(y2, region.ry2 * 1000),
    Math.min(x2, region.rx2 * 1000),
  ];
}

interface Props {
  projectId?: number;
  onElementSelect?: (element: { id: string; label: string }) => void;
  onImageUpdate?: (newImageData: string, opDesc?: string) => Promise<number | void>;
}

/**
 * SmartCanvas — 智能画布 v2
 * 
 * 核心交互：自由点选标记 + 自然语言编辑
 * 不再依赖 AI 识别元素，而是用户自由点击放置标记点，
 * 然后为每个标记输入编辑指令，
 * 发送给 IMAGE 模型（Nano Banana 2）进行 Mask-Free 语义编辑。
 * 
 * 流程：
 * 1. 用户进入画布，看到生成的图片
 * 2. 按 M 或点击 Mark 按钮进入标记模式
 * 3. 点击图片上任意位置放置编号标记 ①②③（最多 10 个）
 * 4. 每个标记可输入编辑指令（如 "把这里改成蓝色"）
 * 5. 提交后，IMAGE 模型原生理解要编辑的区域并返回结果
 */
export default function SmartCanvas({ projectId, onImageUpdate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // #11: useShallow 避免不相关字段触发重渲
  const {
    canvasImage, setCanvasImage,
    markPins, setMarkPins,
    activePin, setActivePin,
    showMarkPanel, setShowMarkPanel,
    markMode, setMarkMode,
    canvasOverlays, updateCanvasOverlay, activeOverlay, setActiveOverlay,
    textOverlays, updateTextOverlay, setTextOverlays,
    activeTextOverlay, setActiveTextOverlay,
  } = useAppStore(useShallow(s => ({
    canvasImage: s.canvasImage, setCanvasImage: s.setCanvasImage,
    markPins: s.markPins, setMarkPins: s.setMarkPins,
    activePin: s.activePin, setActivePin: s.setActivePin,
    showMarkPanel: s.showMarkPanel, setShowMarkPanel: s.setShowMarkPanel,
    markMode: s.markMode, setMarkMode: s.setMarkMode,
    canvasOverlays: s.canvasOverlays, updateCanvasOverlay: s.updateCanvasOverlay,
    activeOverlay: s.activeOverlay, setActiveOverlay: s.setActiveOverlay,
    textOverlays: s.textOverlays, updateTextOverlay: s.updateTextOverlay, setTextOverlays: s.setTextOverlays,
    activeTextOverlay: s.activeTextOverlay, setActiveTextOverlay: s.setActiveTextOverlay,
  })));
  // P1-17: setMarkActions 改从 Context 取
  const setMarkActions = useSetMarkActions();

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  // M3.6: BatchStrategySelector 弹层状态
  const [batchSelectorOpen, setBatchSelectorOpen] = useState(false);
  const [batchSelectorCount, setBatchSelectorCount] = useState(0);
  // P1-#10: offset 同步写入 ref，供 pan 事件处理器读取最新值而不需重绑
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });

  // 框选 region 拖拽预览（Mark 模式下拖动鼠标）
  const [regionPreview, setRegionPreview] = useState<{ rx1: number; ry1: number; rx2: number; ry2: number } | null>(null);
  const regionDragRef = useRef<{ startRx: number; startRy: number; suppressClick: boolean } | null>(null);

  // Mark 编辑中状态（保持组件内部状态）
  const [markEditing, setMarkEditing] = useState(false);

  // 空格键平移追踪
  const spaceHeldRef = useRef(false);
  // Pin 拖拽状态
  const [draggingPin, setDraggingPin] = useState<string | null>(null);
  // Overlay 拖拽状态
  const [draggingOverlay, setDraggingOverlay] = useState<string | null>(null);
  // 文字层拖拽状态
  const [draggingText, setDraggingText] = useState<string | null>(null);
  // 文字分离进度
  const [textSeparating, setTextSeparating] = useState(false);
  // P0/P1 操作进度追踪
  const [aiAction, setAiAction] = useState<string | null>(null);

  // SAM Worker 状态
  const samWorkerRef = useRef<Worker | null>(null);
  const [samReady, setSamReady] = useState(false);
  const [samEncoded, setSamEncoded] = useState(false);

  // SAM Worker 初始化
  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/sam.worker.ts', import.meta.url),
      { type: 'module' }
    );

    worker.onmessage = (e: MessageEvent) => {
      const { type, pinId, maskWidth, maskHeight, maskBuffer, error } = e.data;

      if (type === 'READY') {
        setSamReady(true);
        console.log('[SAM] 模型加载完成');
      }
      else if (type === 'LOADING') {
        console.log('[SAM] 模型加载中...');
      }
      else if (type === 'MODEL_LOADED') {
        console.log('[SAM] 已加载模型:', e.data.modelId);
      }
      else if (type === 'MODEL_FALLBACK') {
        console.warn('[SAM] 模型加载失败,尝试下一个:', e.data.failed, '错误:', e.data.error);
      }
      else if (type === 'LOAD_FAILED') {
        console.error('[SAM] 所有模型加载失败:', e.data.error);
      }
      else if (type === 'ENCODE_DONE') {
        setSamEncoded(true);
        console.log('[SAM] 图像编码完成');
      }
      else if (type === 'MASK_GENERATED') {
        const mask = new Uint8Array(maskBuffer);
        console.log('[SAM] MASK_GENERATED for pin', pinId, 'size', maskWidth, 'x', maskHeight);
        setMarkPins(prev => prev.map(p =>
          p.id === pinId
            ? { ...p, maskData: mask, maskWidth, maskHeight, maskGenerating: false }
            : p
        ));
      }
      else if (type === 'MASK_TOO_SMALL') {
        // SAM 分割失败,降级矩形/圆形 mask:把 useSAM 设回 false
        console.warn('[SAM] mask too small (fillRatio', e.data.fillRatio, '),fallback 矩形 mask');
        setMarkPins(prev => prev.map(p =>
          p.id === pinId
            ? { ...p, useSAM: false, maskData: undefined, maskWidth: undefined, maskHeight: undefined, maskGenerating: false }
            : p
        ));
      }
      else if (type === 'ERROR') {
        console.error('[SAM] Worker 错误:', error);
      }
    };

    samWorkerRef.current = worker;
    // 自动初始化 SAM 模型
    worker.postMessage({ type: 'INIT' });

    return () => worker.terminate();
  }, []);

  // 当图片变化时，重新编码图像特征
  // 修复：Blob URL 创建后必须 revoke，否则每次换图累积一条 blob 引用（长时间编辑 OOM）
  useEffect(() => {
    if (!canvasImage || !samReady || !samWorkerRef.current) return;
    setSamEncoded(false);

    let cancelled = false;
    let createdUrl: string | null = null;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const maxSide = 1024;
      const ratio = Math.min(maxSide / img.width, maxSide / img.height, 1);
      const w = Math.round(img.width * ratio);
      const h = Math.round(img.height * ratio);
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d')!;
      ctx.drawImage(img, 0, 0, w, h);
      offscreen.toBlob((blob) => {
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        createdUrl = url;
        samWorkerRef.current?.postMessage({
          type: 'ENCODE_IMAGE',
          payload: { imageUrl: url },
        });
        // Worker 读完 Blob 后（~200ms fetch 拿到 bytes）可以安全 revoke。
        // 给 2s 余量，足够绝大多数情况。
        setTimeout(() => {
          if (createdUrl === url) {
            URL.revokeObjectURL(url);
            createdUrl = null;
          }
        }, 2000);
      }, 'image/jpeg', 0.9);
    };
    img.src = canvasImage;

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
        createdUrl = null;
      }
    };
  }, [canvasImage, samReady]);

  // 生成位置描述（自然语言）
  const getPositionDesc = useCallback((rx: number, ry: number): string => {
    const vPos = ry < 0.33 ? '顶部' : ry < 0.66 ? '中部' : '底部';
    const hPos = rx < 0.33 ? '左侧' : rx < 0.66 ? '中间' : '右侧';
    if (vPos === '中部' && hPos === '中间') return '画面中央';
    return `画面${vPos}${hPos}`;
  }, []);

  // ============================================
  // v3.0: 双引擎触发 — SAM（像素级 Mask）+ LITE（语义名称）
  // ============================================
  const addPin = useCallback((rx: number, ry: number) => {
    if (markPins.length >= 10) return;
    const pinId = `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    // SAM Worker 是 stub(workers/sam.worker.ts):没真模型时默认 useSAM=false
    // 走矩形/圆形 mask 路径,跟用户 UI 真实状态对齐
    const samAvailable = samReady && samEncoded;
    const pin: MarkPin = {
      id: pinId,
      rx, ry,
      instruction: '',
      positionDesc: getPositionDesc(rx, ry),
      identifying: true,
      maskGenerating: samAvailable,
      useSAM: samAvailable,
    };
    setMarkPins(prev => [...prev, pin]);
    setActivePin(pinId);
    setShowMarkPanel(true);

    // SAM 精准分割:transformers.js v4 SAM processor 期望原图像素坐标(它内部会 normalize)
    if (samWorkerRef.current && samEncoded) {
      samWorkerRef.current.postMessage({
        type: 'DECODE_POINT',
        payload: {
          realX: Math.round(rx * imgSize.w),
          realY: Math.round(ry * imgSize.h),
          pinId,
        },
      });
    } else {
      // SAM 未就绪时跳过 Mask 生成
      setMarkPins(prev => prev.map(p =>
        p.id === pinId ? { ...p, maskGenerating: false } : p
      ));
    }

    if (canvasImage) {
      // 裁剪点击区域 + 整图缩略图作上下文(point pin 仍需上下文判断"这是啥")
      cropAroundPoint(canvasImage, rx, ry).then(({ crop, thumb, cropRx, cropRy, cropBox }) =>
        identifyObjectAction(crop, cropRx, cropRy, thumb).then(r => ({ result: r, cropBox }))
      ).then(({ result, cropBox }) => {
        setMarkPins(prev => prev.map(p => {
          if (p.id !== pinId) return p;
          if (result.success && result.object) {
            // 把 box_2d 从 crop 局部坐标转回整图坐标
            const fullBox = box2dCropToFullImage(result.object.box2d, cropBox);
            return {
              ...p,
              identifying: false,
              identifiedObject: { ...result.object, box2d: fullBox },
              positionDesc: result.object.label,
            };
          }
          console.error('[AddPin] LITE Recognition failed or returned no object:', result.error);
          return { ...p, identifying: false, positionDesc: '⚠️ 识别失败' };
        }));
      }).catch((err) => {
        console.error('[AddPin] LITE API Call Error:', err);
        setMarkPins(prev => prev.map(p =>
          p.id === pinId ? { ...p, identifying: false, positionDesc: '⚠️ 识别失败' } : p
        ));
      });
    }
  }, [markPins.length, getPositionDesc, canvasImage, samEncoded, imgSize]);

  // ============================================
  // v3.3: 框选 Region Pin —— 拖拽创建矩形选区
  // 不调 SAM（直接用矩形作 mask），仍调 LITE 识别"区域里的主要内容"
  // ============================================
  const addRegionPin = useCallback((rx1: number, ry1: number, rx2: number, ry2: number) => {
    if (markPins.length >= 10) return;
    // 归一化：rx,ry 是左上角；regionRx2,regionRy2 是右下角
    const left = Math.min(rx1, rx2);
    const top = Math.min(ry1, ry2);
    const right = Math.max(rx1, rx2);
    const bottom = Math.max(ry1, ry2);
    if (right - left < 0.01 || bottom - top < 0.01) return; // 太小忽略

    const pinId = `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    // SAM 就绪时,region pin 也走 SAM box 输入(像素级精确,跟 point pin 体验一致)
    const samAvailable = samReady && samEncoded;
    const pin: MarkPin = {
      id: pinId,
      rx: left, ry: top,
      regionRx2: right, regionRy2: bottom,
      instruction: '',
      positionDesc: '矩形选区',
      identifying: true,
      maskGenerating: samAvailable,
      useSAM: samAvailable,
    };
    setMarkPins(prev => [...prev, pin]);
    setActivePin(pinId);
    setShowMarkPanel(true);

    // SAM box 输入:sam-vit-base processor 期望原图像素坐标(自动 normalize),不是 1024-scaled
    if (samAvailable && samWorkerRef.current) {
      samWorkerRef.current.postMessage({
        type: 'DECODE_BOX',
        payload: {
          box: [
            Math.round(left * imgSize.w),
            Math.round(top * imgSize.h),
            Math.round(right * imgSize.w),
            Math.round(bottom * imgSize.h),
          ],
          pinId,
        },
      });
    }

    // 关键修复:裁剪区域应该 == 用户 region(不再扩大),让 LITE 严格只看用户标的范围
    if (canvasImage) {
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      const regionW = right - left;
      const regionH = bottom - top;
      // 把 region 范围当作 crop,边界精确,不传 thumb 避免分心
      const cropSize = Math.min(800, Math.max(256, Math.round(Math.max(regionW, regionH) * imgSize.w)));
      cropAroundPoint(canvasImage, cx, cy, cropSize).then(({ crop, cropBox }) => {
        return identifyObjectActionForRegion(crop).then(r => ({ result: r, cropBox }));
      }).then(({ result, cropBox }) => {
        setMarkPins(prev => prev.map(p => {
          if (p.id !== pinId) return p;
          if (result.success && result.object) {
            // 把 LITE 返回的 box_2d 从 crop 局部坐标转回整图坐标 + 限制在用户 region 内
            const fullBox = box2dCropToFullImage(result.object.box2d, cropBox);
            const clampedBox = clampBox2dToRegion(fullBox, {
              rx: left, ry: top, rx2: right, ry2: bottom,
            });
            return {
              ...p,
              identifying: false,
              identifiedObject: { ...result.object, box2d: clampedBox },
              positionDesc: result.object.label,
            };
          }
          return { ...p, identifying: false, positionDesc: '⚠️ 识别失败' };
        }));
      }).catch(err => {
        console.error('[AddRegionPin] LITE Error:', err);
        setMarkPins(prev => prev.map(p =>
          p.id === pinId ? { ...p, identifying: false, positionDesc: '⚠️ 识别失败' } : p
        ));
      });
    }
  }, [markPins.length, canvasImage, imgSize]);

  // 删除标记点
  const removePin = useCallback((pinId: string) => {
    setMarkPins(prev => prev.filter(p => p.id !== pinId));
    if (activePin === pinId) setActivePin(null);
  }, [activePin]);

  // 更新标记点指令
  const updatePinInstruction = useCallback((pinId: string, instruction: string) => {
    setMarkPins(prev => prev.map(p => p.id === pinId ? { ...p, instruction } : p));
  }, []);

  // 切换 Pin 的 SAM 精准分割开关
  const togglePinSAM = useCallback((pinId: string) => {
    // SAM stub 未就绪时,告诉用户 toggle 无效(避免 UI 假状态)
    if (!samReady || !samEncoded) {
      console.warn('[SAM] Worker 未就绪(当前为 stub),已使用矩形 mask');
      return;
    }
    setMarkPins(prev => prev.map(p => {
      if (p.id !== pinId) return p;
      if (isRegionPin(p)) return p;
      const newUseSAM = !p.useSAM;
      if (newUseSAM) {
        if (samWorkerRef.current && samEncoded) {
          // SAM processor 期望原图像素坐标
          samWorkerRef.current.postMessage({
            type: 'DECODE_POINT',
            payload: {
              realX: Math.round(p.rx * imgSize.w),
              realY: Math.round(p.ry * imgSize.h),
              pinId: p.id,
            },
          });
          return { ...p, useSAM: true, maskGenerating: true };
        }
        return { ...p, useSAM: true };
      } else {
        return { ...p, useSAM: false, maskData: undefined, maskWidth: undefined, maskHeight: undefined, maskGenerating: false };
      }
    }));
  }, [samReady, samEncoded, imgSize]);

  // 清除所有标记
  const clearPins = useCallback(() => {
    setMarkPins([]);
    setActivePin(null);
    setShowMarkPanel(false);
  }, []);

  // 加载图片到 Canvas
  useEffect(() => {
    if (!canvasImage || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      setImgSize({ w: img.width, h: img.height });

      const container = containerRef.current;
      if (container) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const fitScale = Math.min(cw / img.width, ch / img.height, 1) * 0.85;
        setScale(fitScale);
        setOffset({
          x: (cw - img.width * fitScale) / 2,
          y: (ch - img.height * fitScale) / 2,
        });
      }

      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
    };
    img.src = canvasImage;
  }, [canvasImage]);

  // 点击画布（Mark 模式下放置标记点）
  // v3.3: Mark 模式 mousedown/up — 点击 = 点选 pin，拖拽 = 框选 region pin
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !markMode) return;

    const screenToImageRel = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const imgW = imgSize.w * scale;
      const imgH = imgSize.h * scale;
      return {
        rx: (x - offsetRef.current.x) / imgW,
        ry: (y - offsetRef.current.y) / imgH,
      };
    };

    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-pin-marker]')) return;
      if (t.closest('[data-edit-panel]')) return;
      if (t.closest('[data-toolbar]')) return;
      if (spaceHeldRef.current) return; // space = 平移模式

      const { rx, ry } = screenToImageRel(e.clientX, e.clientY);
      if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;
      regionDragRef.current = { startRx: rx, startRy: ry, suppressClick: false };
    };

    const onMove = (e: MouseEvent) => {
      if (!regionDragRef.current) return;
      const { startRx, startRy } = regionDragRef.current;
      const { rx, ry } = screenToImageRel(e.clientX, e.clientY);
      const clampedRx = Math.max(0, Math.min(1, rx));
      const clampedRy = Math.max(0, Math.min(1, ry));
      const imgW = imgSize.w * scale;
      const imgH = imgSize.h * scale;
      const dxPx = Math.abs(clampedRx - startRx) * imgW;
      const dyPx = Math.abs(clampedRy - startRy) * imgH;
      // 阈值：拖动超过 6px 即进入框选预览
      if (dxPx > 6 || dyPx > 6) {
        regionDragRef.current.suppressClick = true;
        setRegionPreview({
          rx1: Math.min(startRx, clampedRx),
          ry1: Math.min(startRy, clampedRy),
          rx2: Math.max(startRx, clampedRx),
          ry2: Math.max(startRy, clampedRy),
        });
      }
    };

    const onUp = () => {
      const drag = regionDragRef.current;
      if (!drag) return;
      const preview = regionPreview;
      regionDragRef.current = null;
      setRegionPreview(null);

      if (drag.suppressClick && preview) {
        // 框选 — 创建 region pin
        addRegionPin(preview.rx1, preview.ry1, preview.rx2, preview.ry2);
      } else {
        // 纯点击 — 创建 point pin
        const { startRx, startRy } = drag;
        if (startRx < 0 || startRx > 1 || startRy < 0 || startRy > 1) return;
        addPin(startRx, startRy);
      }
    };

    container.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      container.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [markMode, imgSize.w, imgSize.h, scale, regionPreview, addPin, addRegionPin]);

  // 上传参考图
  const handlePinImageUpload = useCallback((pinId: string) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        setMarkPins(prev => prev.map(p =>
          p.id === pinId ? { ...p, referenceImage: dataUrl } : p
        ));
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }, []);

  // 移除参考图
  const removePinImage = useCallback((pinId: string) => {
    setMarkPins(prev => prev.map(p =>
      p.id === pinId ? { ...p, referenceImage: undefined } : p
    ));
  }, []);

  // ============================================
  // v3.1: Mark 批量编辑提交（支持 SAM 开关混合场景）
  // - SAM-ON 的 Pin：使用 SAM 精准 Mask
  // - SAM-OFF 的 Pin：在合并 Mask 上画圆形白色区域
  // - 全部 SAM-OFF：不传 Mask，不做 Alpha 合成
  // ============================================
  const handleMarkSubmit = useCallback(async () => {
    if (!canvasImage || markPins.length === 0) return;

    // 过滤有指令或有参考图的标记
    const validPins = markPins.filter(p => p.instruction.trim() || p.referenceImage);
    if (validPins.length === 0) return;

    // 按 SAM 开关分组
    const samOnPins = validPins.filter(p => p.useSAM && p.maskData && p.maskWidth && p.maskHeight);
    const samOffPins = validPins.filter(p => !p.useSAM || !(p.maskData && p.maskWidth && p.maskHeight));
    const hasAnyMask = samOnPins.length > 0;

    // 构建合并 Mask（混合策略）
    let mergedMaskBase64: string | undefined;
    let compositeMaskCanvas: HTMLCanvasElement | undefined;

    if (hasAnyMask || samOffPins.length > 0) {
      // Step 1: 先合并 SAM-ON 的精准 Mask
      if (hasAnyMask) {
        const maskItems: MaskItem[] = samOnPins.map(p => ({
          data: p.maskData!,
          width: p.maskWidth!,
          height: p.maskHeight!,
        }));
        compositeMaskCanvas = mergeMasks(maskItems, imgSize.w, imgSize.h);
      } else {
        // 全部 SAM-OFF，创建空白黑色画布
        compositeMaskCanvas = document.createElement('canvas');
        compositeMaskCanvas.width = imgSize.w;
        compositeMaskCanvas.height = imgSize.h;
        const emptyCtx = compositeMaskCanvas.getContext('2d')!;
        emptyCtx.fillStyle = '#000000';
        emptyCtx.fillRect(0, 0, imgSize.w, imgSize.h);
      }

      // Step 2: 为 SAM-OFF 的 Pin 填白色 mask
      //   - region pin（有 regionRx2/regionRy2）→ 矩形
      //   - 普通 SAM-OFF pin → 圆形（图片短边 12%）
      if (samOffPins.length > 0 && compositeMaskCanvas) {
        const ctx = compositeMaskCanvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        for (const pin of samOffPins) {
          if (isRegionPin(pin)) {
            const x = Math.round(pin.rx * imgSize.w);
            const y = Math.round(pin.ry * imgSize.h);
            const w = Math.round((pin.regionRx2! - pin.rx) * imgSize.w);
            const h = Math.round((pin.regionRy2! - pin.ry) * imgSize.h);
            ctx.fillRect(x, y, w, h);
          } else {
            const cx = Math.round(pin.rx * imgSize.w);
            const cy = Math.round(pin.ry * imgSize.h);
            const radius = Math.round(Math.min(imgSize.w, imgSize.h) * 0.12);
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 当存在 SAM 精分割 OR 任何 region 框选时都传 mask（让 AI 知道编辑边界）
      const hasAnyRegion = validPins.some(p => isRegionPin(p));
      if ((hasAnyMask || hasAnyRegion) && compositeMaskCanvas) {
        mergedMaskBase64 = canvasToBase64(compositeMaskCanvas);
      }
    }

    const elements: MarkedElement[] = validPins.map((pin, i) => {
      const isReg = isRegionPin(pin);
      const labelEn = pin.identifiedObject?.labelEn
        || (isReg
            ? `rectangular region from (${Math.round(pin.rx * 100)}%, ${Math.round(pin.ry * 100)}%) to (${Math.round((pin.regionRx2 ?? pin.rx) * 100)}%, ${Math.round((pin.regionRy2 ?? pin.ry) * 100)}%)`
            : `area at ${Math.round(pin.rx * 100)}% from left, ${Math.round(pin.ry * 100)}% from top`);
      return {
        markNumber: i + 1,
        label: pin.identifiedObject?.label || pin.positionDesc,
        labelEn,
        instruction: pin.instruction.trim() || '按参考图替换此区域',
        referenceImage: pin.referenceImage,
        objectName: pin.identifiedObject?.labelEn,
        objectNameZh: pin.identifiedObject?.label,
      };
    });

    setMarkEditing(true);
    try {
      const result = await markEditAction({
        originalImage: canvasImage,
        markedElements: elements,
        maskImage: mergedMaskBase64,
      });

      if (result.success && result.imageData) {
        // v3.1: Alpha 合成保障（仅当有 Mask 时执行）
        let finalImage = result.imageData;
        if (compositeMaskCanvas && mergedMaskBase64) {
          try {
            finalImage = await applyPerfectCompositing(
              canvasImage,
              result.imageData,
              compositeMaskCanvas
            );
          } catch (compErr) {
            console.warn('[Alpha合成] 降级使用原始 AI 结果:', compErr);
          }
        }

        setCanvasImage(finalImage);
        
        // 解析描述
        const editDesc = elements.map(e => e.instruction).filter(Boolean).join('、').slice(0, 30) || 'Mark 编辑';
        
        let newDbId: number | void = undefined;
        if (onImageUpdate) {
           newDbId = await onImageUpdate(finalImage, editDesc);
        }
        
        if (projectId) await recordUsage(projectId, 'mark_edit', '1:1');

        // 自动追加工作流节点
        if (typeof newDbId === 'number') {
          const wf = useWorkflowStore.getState();
          const genCount = wf.nodes.length;
          if (genCount === 0) {
            wf.addSourceNode(newDbId, finalImage, '首次生成');
          } else {
            // 当前处于 SmartCanvas，最新的必定是前趋节点
            const lastNodeId = wf.selectedNodeId || wf.nodes[wf.nodes.length - 1].id;
            const label = genCount === 1 ? '二次修改' : `第${genCount + 1}次修改`;
            wf.addChildNode(newDbId, lastNodeId, finalImage, editDesc, label);
          }
        }

        clearPins();
      } else {
        console.error('Mark edit failed:', result.error);
      }
    } catch (err) {
      console.error('Mark edit error:', err);
    } finally {
      setMarkEditing(false);
    }
  }, [canvasImage, markPins, projectId, setCanvasImage, onImageUpdate, clearPins, imgSize]);

  // 缩放（按钮式，对容器中心缩放）
  const handleZoom = useCallback((delta: number) => {
    const container = containerRef.current;
    if (!container || imgSize.w === 0) {
      setScale(s => Math.max(0.2, Math.min(3, s + delta)));
      return;
    }
    const rect = container.getBoundingClientRect();
    const anchorX = rect.width / 2;
    const anchorY = rect.height / 2;
    setScale(prev => {
      const next = Math.max(0.2, Math.min(3, prev + delta));
      if (next === prev) return prev;
      const k = next / prev;
      // 保持 anchor 在图片中对应的世界坐标不变
      setOffset(o => ({
        x: anchorX - (anchorX - o.x) * k,
        y: anchorY - (anchorY - o.y) * k,
      }));
      return next;
    });
  }, [imgSize.w]);

  // 滚轮缩放 — PS/Figma 标准：以鼠标所在位置为锚点
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;
      // 指数因子比固定加法更顺滑
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      setScale(prev => {
        const next = Math.max(0.2, Math.min(3, prev * factor));
        if (next === prev) return prev;
        const k = next / prev;
        setOffset(o => ({
          x: anchorX - (anchorX - o.x) * k,
          y: anchorY - (anchorY - o.y) * k,
        }));
        return next;
      });
    };
    container.addEventListener('wheel', handler, { passive: false });
    return () => container.removeEventListener('wheel', handler);
  }, []);

  // P0-8: 监听容器尺寸变化 → 重新 fit（窗口 resize / 面板切换都会触发）
  useEffect(() => {
    const container = containerRef.current;
    if (!container || imgSize.w === 0) return;
    let lastW = container.clientWidth;
    let lastH = container.clientHeight;
    const ro = new ResizeObserver(() => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      // 宽高没实质变化就跳过
      if (Math.abs(cw - lastW) < 2 && Math.abs(ch - lastH) < 2) return;
      lastW = cw;
      lastH = ch;
      const fitScale = Math.min(cw / imgSize.w, ch / imgSize.h, 1) * 0.85;
      setScale(fitScale);
      setOffset({
        x: (cw - imgSize.w * fitScale) / 2,
        y: (ch - imgSize.h * fitScale) / 2,
      });
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [imgSize.w, imgSize.h]);

  // 拖拽平移（Space+Drag 在任何模式都可用；非 Mark 模式下直接拖拽）
  // P1-#10: effect 只依赖 markMode，offset 通过 ref 取最新值，避免每次 pan 都重绑 listeners
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let dragging = false;
    let startX = 0, startY = 0, startOx = 0, startOy = 0;

    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-pin-marker]')) return;
      if ((e.target as HTMLElement).closest('[data-edit-panel]')) return;
      if ((e.target as HTMLElement).closest('[data-toolbar]')) return;
      if (markMode && !spaceHeldRef.current) return;
      dragging = true;
      startX = e.clientX; startY = e.clientY;
      startOx = offsetRef.current.x; startOy = offsetRef.current.y;
      container.style.cursor = 'grabbing';
    };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      setOffset({
        x: startOx + (e.clientX - startX),
        y: startOy + (e.clientY - startY),
      });
    };
    const onUp = () => {
      dragging = false;
      container.style.cursor = markMode
        ? (spaceHeldRef.current ? 'grab' : 'crosshair')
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
  }, [markMode]);

  // 重置视图
  const handleReset = useCallback(() => {
    const container = containerRef.current;
    if (!container || imgSize.w === 0) return;
    const fitScale = Math.min(container.clientWidth / imgSize.w, container.clientHeight / imgSize.h, 1) * 0.85;
    setScale(fitScale);
    setOffset({
      x: (container.clientWidth - imgSize.w * fitScale) / 2,
      y: (container.clientHeight - imgSize.h * fitScale) / 2,
    });
  }, [imgSize]);

  // 键盘快捷键 + 空格键追踪
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        spaceHeldRef.current = true;
        if (containerRef.current) containerRef.current.style.cursor = 'grab';
      }
      if (e.key === 'm' || e.key === 'M') {
        setMarkMode(prev => !prev);
      }
      if (e.key === 'Escape') {
        setMarkMode(false);
        setShowMarkPanel(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceHeldRef.current = false;
        if (containerRef.current) {
          containerRef.current.style.cursor = markMode ? 'crosshair' : 'default';
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [markMode]);

  // 融合再生成回调：合成当前画布 + overlay 后调用生图 API
  const handleMergeAndGenerate = useCallback(async () => {
    if (!canvasImage) return;
    const overlays = useAppStore.getState().canvasOverlays;
    if (overlays.filter(o => o.visible).length === 0) return;

    setMarkEditing(true);
    try {
      // 1. 合成图片
      const mergedImage = await mergeOverlaysToImage(canvasImage, overlays);

      // 2. 调用生图 API，以合成图作为参考图
      const result = await generateImageAction({
        prompt: '将图中所有叠加素材自然地融入画面，保持整体光照和风格一致，确保 Logo 和图标清晰可见',
        referenceImages: [mergedImage],
        aspectRatio: '1:1',
      });

      if (result.success && result.imageData) {
        // 3. 更新画布
        setCanvasImage(result.imageData);
        onImageUpdate?.(result.imageData);
        // 清除已融合的 overlay
        useAppStore.getState().clearCanvasOverlays();
        // 记录用量
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
      }
    } catch (err) {
      console.error('Merge & Generate failed:', err);
    } finally {
      setMarkEditing(false);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // ── P2: 文字分离（OCR → 无文字再生成 → 可编辑文字层）──
  const handleTextSeparate = useCallback(async () => {
    if (!canvasImage) return;
    setTextSeparating(true);
    setMarkEditing(true);
    try {
      // 1. OCR 识别文字
      const ocrResult = await ocrDetectAction(canvasImage);
      if (!ocrResult.success || !ocrResult.texts || ocrResult.texts.length === 0) {
        console.log('[TextSeparate] 未检测到文字');
        return;
      }

      // 2. 转换为 TextOverlay（归一化 0-1000 → 0-1）
      const newTextOverlays: TextOverlay[] = ocrResult.texts.map(t => ({
        id: t.id,
        text: t.text,
        rx: t.bbox[1] / 1000,
        ry: t.bbox[0] / 1000,
        rw: (t.bbox[3] - t.bbox[1]) / 1000,
        rh: (t.bbox[2] - t.bbox[0]) / 1000,
        fontSize: t.fontSize,
        color: t.color,
        fontWeight: t.fontWeight,
        textAlign: t.textAlign,
        visible: true,
        editing: false,
      }));

      // 3. 调用生图 API 移除文字
      const removeTextPrompt = '请移除图片中所有的文字、标题、标语、品牌名。保持原有画面的整体风格、色调、光照和构图完全一致，只去掉文字部分，自然修复文字所在区域的背景。';
      const result = await generateImageAction({
        prompt: removeTextPrompt,
        referenceImages: [canvasImage],
        aspectRatio: '1:1',
      });

      if (result.success && result.imageData) {
        // 4. 更新画布为无文字版本
        setCanvasImage(result.imageData);
        onImageUpdate?.(result.imageData);
        // 5. 设置可编辑文字层
        setTextOverlays(newTextOverlays);
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
        console.log(`[TextSeparate] 分离完成，检测到 ${newTextOverlays.length} 个文字区域`);
      }
    } catch (err) {
      console.error('[TextSeparate] 失败:', err);
    } finally {
      setTextSeparating(false);
      setMarkEditing(false);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId, setTextOverlays]);

  // ── P0: 背景移除 ──
  const handleRemoveBackground = useCallback(async () => {
    if (!canvasImage) return;
    setMarkEditing(true);
    setAiAction('remove-bg');
    try {
      const result = await backgroundAction({ imageData: canvasImage, action: 'remove' });
      if (result.success && result.imageData) {
        setCanvasImage(result.imageData);
        const dbId = await onImageUpdate?.(result.imageData, '移除背景');
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
        if (typeof dbId === 'number') {
          const wf = useWorkflowStore.getState();
          const genCount = wf.nodes.length;
          const parentNodeId = genCount > 0 ? wf.nodes[genCount - 1].id : undefined;
          if (parentNodeId) {
            wf.addChildNode(dbId, parentNodeId, result.imageData, '移除背景', `第${genCount + 1}次修改`);
          } else {
            wf.addSourceNode(dbId, result.imageData, '移除背景');
          }
        }
      } else {
        console.error('[RemoveBG]', result.error);
      }
    } catch (err) {
      console.error('[RemoveBG] error:', err);
    } finally {
      setMarkEditing(false);
      setAiAction(null);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // ── P0: 背景替换 ──
  const handleReplaceBackground = useCallback(async (scenePrompt: string) => {
    if (!canvasImage) return;
    setMarkEditing(true);
    setAiAction('replace-bg');
    try {
      const result = await backgroundAction({ imageData: canvasImage, action: 'replace', scenePrompt });
      if (result.success && result.imageData) {
        setCanvasImage(result.imageData);
        const opDesc = `替换背景: ${scenePrompt.slice(0, 10)}`;
        const dbId = await onImageUpdate?.(result.imageData, opDesc);
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
        if (typeof dbId === 'number') {
          const wf = useWorkflowStore.getState();
          const genCount = wf.nodes.length;
          const parentNodeId = genCount > 0 ? wf.nodes[genCount - 1].id : undefined;
          if (parentNodeId) {
            wf.addChildNode(dbId, parentNodeId, result.imageData, opDesc, `第${genCount + 1}次修改`);
          } else {
            wf.addSourceNode(dbId, result.imageData, opDesc);
          }
        }
      } else {
        console.error('[ReplaceBG]', result.error);
      }
    } catch (err) {
      console.error('[ReplaceBG] error:', err);
    } finally {
      setMarkEditing(false);
      setAiAction(null);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // ── P0: Outpainting 画布扩展 ──
  const handleOutpaint = useCallback(async (direction: string, aspectRatio?: string) => {
    if (!canvasImage) return;
    setMarkEditing(true);
    setAiAction('outpaint');
    try {
      const result = await backgroundAction({
        imageData: canvasImage,
        action: 'outpaint',
        expandDirection: direction as 'left' | 'right' | 'top' | 'bottom' | 'all',
        aspectRatio,
      });
      if (result.success && result.imageData) {
        setCanvasImage(result.imageData);
        const opDesc = `画布扩展: ${direction}`;
        const dbId = await onImageUpdate?.(result.imageData, opDesc);
        if (projectId) await recordUsage(projectId, 'generate', aspectRatio || '1:1');
        if (typeof dbId === 'number') {
          const wf = useWorkflowStore.getState();
          const genCount = wf.nodes.length;
          const parentNodeId = genCount > 0 ? wf.nodes[genCount - 1].id : undefined;
          if (parentNodeId) {
            wf.addChildNode(dbId, parentNodeId, result.imageData, opDesc, `第${genCount + 1}次修改`);
          } else {
            wf.addSourceNode(dbId, result.imageData, opDesc);
          }
        }
      } else {
        console.error('[Outpaint]', result.error);
      }
    } catch (err) {
      console.error('[Outpaint] error:', err);
    } finally {
      setMarkEditing(false);
      setAiAction(null);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // ── P1: 智能擦除 ──
  const handleEraseObject = useCallback(async (erasePrompt: string) => {
    if (!canvasImage) return;
    setMarkEditing(true);
    setAiAction('erase');
    try {
      const result = await backgroundAction({ imageData: canvasImage, action: 'erase', erasePrompt });
      if (result.success && result.imageData) {
        setCanvasImage(result.imageData);
        const opDesc = `智能擦除: ${erasePrompt.slice(0, 10)}`;
        const dbId = await onImageUpdate?.(result.imageData, opDesc);
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
        if (typeof dbId === 'number') {
          const wf2 = useWorkflowStore.getState();
          const genCount = wf2.nodes.length;
          const parentNodeId = genCount > 0 ? wf2.nodes[genCount - 1].id : undefined;
          if (parentNodeId) {
            wf2.addChildNode(dbId, parentNodeId, result.imageData, opDesc, `第${genCount + 1}次修改`);
          } else {
            wf2.addSourceNode(dbId, result.imageData, opDesc);
          }
        }
      } else {
        console.error('[Erase]', result.error);
      }
    } catch (err) {
      console.error('[Erase] error:', err);
    } finally {
      setMarkEditing(false);
      setAiAction(null);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // ── P1: 风格迁移 ──
  const handleApplyStyle = useCallback(async (stylePrompt: string) => {
    if (!canvasImage) return;
    setMarkEditing(true);
    setAiAction('style');
    try {
      const result = await backgroundAction({ imageData: canvasImage, action: 'style', stylePrompt });
      if (result.success && result.imageData) {
        setCanvasImage(result.imageData);
        const opDesc = `风格: ${stylePrompt.slice(0, 10)}`;
        const dbId = await onImageUpdate?.(result.imageData, opDesc);
        if (projectId) await recordUsage(projectId, 'generate', '1:1');
        if (typeof dbId === 'number') {
          const wf3 = useWorkflowStore.getState();
          const genCount = wf3.nodes.length;
          const parentNodeId = genCount > 0 ? wf3.nodes[genCount - 1].id : undefined;
          if (parentNodeId) {
            wf3.addChildNode(dbId, parentNodeId, result.imageData, opDesc, `第${genCount + 1}次修改`);
          } else {
            wf3.addSourceNode(dbId, result.imageData, opDesc);
          }
        }
      } else {
        console.error('[Style]', result.error);
      }
    } catch (err) {
      console.error('[Style] error:', err);
    } finally {
      setMarkEditing(false);
      setAiAction(null);
    }
  }, [canvasImage, setCanvasImage, onImageUpdate, projectId]);

  // M3.6: submit 入口改为打开 BatchStrategySelector,用户选完模式才真正调 handleMarkSubmit
  const requestMarkSubmit = useCallback(() => {
    if (!canvasImage || markPins.length === 0) return;
    const validCount = markPins.filter(p => p.instruction.trim() || p.referenceImage).length;
    if (validCount === 0) return;
    setBatchSelectorCount(validCount);
    setBatchSelectorOpen(true);
  }, [canvasImage, markPins]);

  // 弹层 onConfirm:目前不论 mode 都走原 handleMarkSubmit(默认 separate-masks 已 token 优化)
  // M4 时再实装 independent 串行循环
  const handleBatchPlanConfirm = useCallback(async (_plan: BatchPlan) => {
    setBatchSelectorOpen(false);
    void _plan;
    await handleMarkSubmit();
  }, [handleMarkSubmit]);

  // P0-2: 注册 markActions 时仅挂 **一次** 稳定外壳（useRef 持最新回调，外壳永不变）
  // 原方案每次任一 handler 身份变就重建整个对象 → LayerTree 订阅端雪崩重渲
  const callbackRefs = useRef({
    submit: requestMarkSubmit,
    updateInstruction: updatePinInstruction,
    removePin,
    clearPins,
    toggleSAM: togglePinSAM,
    uploadImage: handlePinImageUpload,
    removeImage: removePinImage,
    mergeAndGenerate: handleMergeAndGenerate,
    textSeparate: handleTextSeparate,
    removeBackground: handleRemoveBackground,
    replaceBackground: handleReplaceBackground,
    outpaint: handleOutpaint,
    eraseObject: handleEraseObject,
    applyStyle: handleApplyStyle,
  });
  // 每次渲染把最新引用写回 ref（同步，不触发订阅）
  callbackRefs.current = {
    submit: requestMarkSubmit,
    updateInstruction: updatePinInstruction,
    removePin,
    clearPins,
    toggleSAM: togglePinSAM,
    uploadImage: handlePinImageUpload,
    removeImage: removePinImage,
    mergeAndGenerate: handleMergeAndGenerate,
    textSeparate: handleTextSeparate,
    removeBackground: handleRemoveBackground,
    replaceBackground: handleReplaceBackground,
    outpaint: handleOutpaint,
    eraseObject: handleEraseObject,
    applyStyle: handleApplyStyle,
  };

  useEffect(() => {
    const stable = {
      submit: () => callbackRefs.current.submit(),
      updateInstruction: (id: string, ins: string) => callbackRefs.current.updateInstruction(id, ins),
      removePin: (id: string) => callbackRefs.current.removePin(id),
      clearPins: () => callbackRefs.current.clearPins(),
      toggleSAM: (id: string) => callbackRefs.current.toggleSAM(id),
      uploadImage: (id: string) => callbackRefs.current.uploadImage(id),
      removeImage: (id: string) => callbackRefs.current.removeImage(id),
      mergeAndGenerate: () => callbackRefs.current.mergeAndGenerate(),
      textSeparate: () => callbackRefs.current.textSeparate(),
      removeBackground: () => callbackRefs.current.removeBackground(),
      replaceBackground: (s: string) => callbackRefs.current.replaceBackground(s),
      outpaint: (d: string, ar?: string) => callbackRefs.current.outpaint(d, ar),
      eraseObject: (p: string) => callbackRefs.current.eraseObject(p),
      applyStyle: (p: string) => callbackRefs.current.applyStyle(p),
    };
    setMarkActions(stable);
    return () => setMarkActions({});
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%', height: '100%',
        position: 'relative', overflow: 'hidden',
        background: 'var(--ps-bg-canvas, #f9fafb)',
        cursor: markMode ? 'crosshair' : 'default',
        userSelect: markMode ? 'none' : 'auto',
      }}
    >
      {/* 画布 + 标记点覆盖层 */}
      <div style={{
        position: 'absolute',
        left: offset.x, top: offset.y,
        width: imgSize.w * scale, height: imgSize.h * scale,
        transition: 'none',
      }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%', height: '100%',
            borderRadius: 8,
            boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
          }}
        />

        {/* v3.2: SAM Mask 半透明覆盖层 — P1-#9: 改用 MaskOverlay（useEffect + 缓存 canvas） */}
        {markPins.map(pin => {
          if (!pin.useSAM || !pin.maskData || !pin.maskWidth || !pin.maskHeight) return null;
          return (
            <MaskOverlay
              key={`mask-${pin.id}`}
              maskData={pin.maskData}
              maskWidth={pin.maskWidth}
              maskHeight={pin.maskHeight}
              active={activePin === pin.id}
            />
          );
        })}

        {/* AI 识别的 bbox 推荐范围(虚线弱化样式,只在 active Pin 时显示) */}
        {markPins.map(pin => {
          if (!pin.identifiedObject?.box2d || activePin !== pin.id) return null;
          const b = pin.identifiedObject.box2d; // [y1, x1, y2, x2] 归一化 0-1000
          // 如果用户标的 region 跟 AI box2d 大致一致(IoU > 0.6),不显示重复框
          if (isRegionPin(pin)) {
            const aiX1 = b[1] / 1000, aiY1 = b[0] / 1000, aiX2 = b[3] / 1000, aiY2 = b[2] / 1000;
            const userX1 = pin.rx, userY1 = pin.ry, userX2 = pin.regionRx2!, userY2 = pin.regionRy2!;
            const ix1 = Math.max(aiX1, userX1), iy1 = Math.max(aiY1, userY1);
            const ix2 = Math.min(aiX2, userX2), iy2 = Math.min(aiY2, userY2);
            const interArea = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
            const aiArea = (aiX2 - aiX1) * (aiY2 - aiY1);
            const userArea = (userX2 - userX1) * (userY2 - userY1);
            const iou = interArea / (aiArea + userArea - interArea);
            if (iou > 0.6) return null;  // 重叠度高就不显示,避免双框困惑
          }
          return (
            <div
              key={`bbox-${pin.id}`}
              style={{
                position: 'absolute',
                left: `${(b[1] / 1000) * 100}%`,
                top: `${(b[0] / 1000) * 100}%`,
                width: `${((b[3] - b[1]) / 1000) * 100}%`,
                height: `${((b[2] - b[0]) / 1000) * 100}%`,
                border: '1.5px dashed rgba(16,185,129,0.65)',
                borderRadius: 4,
                background: 'transparent',
                pointerEvents: 'none',
                zIndex: 5,
                transition: 'all 0.2s ease',
              }}
            >
              {/* AI 推荐角标 */}
              <div style={{
                position: 'absolute', top: -16, left: 0,
                padding: '1px 5px', borderRadius: 3,
                background: 'rgba(5,150,105,0.85)', color: '#fff',
                fontSize: 9, fontWeight: 600, whiteSpace: 'nowrap',
                letterSpacing: 0.3,
              }}>
                AI 识别 · {pin.identifiedObject.label}
              </div>
            </div>
          );
        })}

        {/* 拖拽预览矩形（创建 region pin 中） */}
        {regionPreview && (
          <div
            style={{
              position: 'absolute',
              left: `${regionPreview.rx1 * 100}%`,
              top: `${regionPreview.ry1 * 100}%`,
              width: `${(regionPreview.rx2 - regionPreview.rx1) * 100}%`,
              height: `${(regionPreview.ry2 - regionPreview.ry1) * 100}%`,
              border: '1.5px dashed #2680EB',
              background: 'rgba(38,128,235,0.15)',
              boxShadow: '0 0 0 1px rgba(255,255,255,0.4) inset',
              pointerEvents: 'none',
              zIndex: 12,
            }}
          />
        )}

        {/* Region pin 矩形边框（点选 pin 仍然在下面渲染圆点） */}
        {markPins.map((pin, i) => {
          if (!isRegionPin(pin)) return null;
          const isActive = activePin === pin.id;
          const w = pin.regionRx2! - pin.rx;
          const h = pin.regionRy2! - pin.ry;
          return (
            <div
              key={`region-${pin.id}`}
              data-pin-marker
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setActivePin(isActive ? null : pin.id);
                setShowMarkPanel(true);
              }}
              style={{
                position: 'absolute',
                left: `${pin.rx * 100}%`,
                top: `${pin.ry * 100}%`,
                width: `${w * 100}%`,
                height: `${h * 100}%`,
                border: isActive ? '2px solid #2680EB' : '1.5px solid rgba(38,128,235,0.7)',
                background: isActive ? 'rgba(38,128,235,0.12)' : 'rgba(38,128,235,0.06)',
                boxShadow: isActive ? '0 0 0 3px rgba(38,128,235,0.18)' : 'none',
                cursor: 'pointer',
                zIndex: isActive ? 14 : 11,
              }}
            >
              {/* 编号角标 */}
              <div style={{
                position: 'absolute', top: -10, left: -10,
                width: 22, height: 22, borderRadius: '50%',
                background: pin.identifiedObject ? '#10b981' : '#2680EB',
                color: '#fff',
                fontSize: 11, fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '2px solid #fff',
                boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
              }}>{i + 1}</div>
              {/* 物体标签 */}
              {!pin.identifying && (
                <div style={{
                  position: 'absolute', top: -10, left: 18,
                  padding: '2px 8px', borderRadius: 999, height: 20,
                  background: pin.identifiedObject ? '#059669' : 'rgba(113,113,122,0.9)',
                  color: '#fff', fontSize: 10, fontWeight: 700, whiteSpace: 'nowrap',
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                }}>
                  📦 {pin.identifiedObject?.label || pin.positionDesc}
                </div>
              )}
              {pin.identifying && (
                <div style={{
                  position: 'absolute', top: -10, left: 18,
                  padding: '2px 8px', borderRadius: 999, height: 20,
                  background: 'rgba(38,128,235,0.85)',
                  color: '#fff', fontSize: 10, fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                }}>
                  <Loader2 size={9} className="anim-spin" /> 识别中…
                </div>
              )}
              {/* 已有指令小标 */}
              {pin.instruction.trim() && (
                <div style={{
                  position: 'absolute', top: -8, right: -8,
                  width: 14, height: 14, borderRadius: '50%',
                  background: '#f59e0b', border: '2px solid #fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <span style={{ fontSize: 8, color: '#fff', fontWeight: 800 }}>✓</span>
                </div>
              )}
            </div>
          );
        })}

        {/* 标记点渲染（支持拖拽） — 仅 point pin */}
        {markPins.map((pin, i) => {
          if (isRegionPin(pin)) return null;
          const isActive = activePin === pin.id;
          const isDragging = draggingPin === pin.id;
          return (
            <div
              key={pin.id}
              data-pin-marker
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                // 开始拖拽 Pin
                setDraggingPin(pin.id);
                setActivePin(pin.id);
                setShowMarkPanel(true);
                const startMX = e.clientX;
                const startMY = e.clientY;
                const startRx = pin.rx;
                const startRy = pin.ry;
                let moved = false;
                let lastRx = startRx;
                let lastRy = startRy;
                const imgW = imgSize.w * scale;
                const imgH = imgSize.h * scale;

                const onMove = (me: MouseEvent) => {
                  const dx = me.clientX - startMX;
                  const dy = me.clientY - startMY;
                  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
                  if (!moved) return;
                  lastRx = Math.max(0, Math.min(1, startRx + dx / imgW));
                  lastRy = Math.max(0, Math.min(1, startRy + dy / imgH));
                  setMarkPins(prev => prev.map(p =>
                    p.id === pin.id ? { ...p, rx: lastRx, ry: lastRy } : p
                  ));
                };
                const onUp = () => {
                  setDraggingPin(null);
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                  if (!moved) {
                    // 如果没有移动就是纯点击——切换选中
                    setActivePin(prev => prev === pin.id ? null : pin.id);
                  } else if (canvasImage) {
                    // 拖拽完成——用 lastRx/lastRy（实时坐标，非闭包旧值）
                    setMarkPins(prev => prev.map(pp =>
                      pp.id === pin.id ? { ...pp, identifying: true, identifiedObject: undefined, maskData: undefined } : pp
                    ));
                    // 重新触发 LITE 识别（用最新坐标）
                    identifyObjectAction(canvasImage, lastRx, lastRy).then(result => {
                      setMarkPins(prev => prev.map(pp => {
                        if (pp.id !== pin.id) return pp;
                        if (result.success && result.object) {
                          return { ...pp, identifying: false, identifiedObject: result.object, positionDesc: result.object.label };
                        }
                        console.error('[DragPin] LITE Recognition failed or returned no object:', result.error);
                        return { ...pp, identifying: false, positionDesc: '⚠️ 识别失败' };
                      }));
                    }).catch(err => {
                      console.error('[DragPin] LITE API Call Error:', err);
                      setMarkPins(prev => prev.map(pp =>
                        pp.id === pin.id ? { ...pp, identifying: false, positionDesc: '⚠️ 识别失败' } : pp
                      ));
                    });
                    // 仅当 SAM 开关开启时重新触发 SAM
                    if (pin.useSAM && samWorkerRef.current && samEncoded) {
                      const maxSide = 1024;
                      const ratio = Math.min(maxSide / imgSize.w, maxSide / imgSize.h, 1);
                      const samW = Math.round(imgSize.w * ratio);
                      const samH = Math.round(imgSize.h * ratio);
                      samWorkerRef.current.postMessage({
                        type: 'DECODE_POINT',
                        payload: {
                          realX: Math.round(lastRx * samW),
                          realY: Math.round(lastRy * samH),
                          pinId: pin.id,
                        },
                      });
                    }
                  }
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              style={{
                position: 'absolute',
                left: `${pin.rx * 100}%`,
                top: `${pin.ry * 100}%`,
                transform: 'translate(-50%, -50%)',
                zIndex: isActive ? 15 : 10,
                cursor: isDragging ? 'grabbing' : 'grab',
                userSelect: 'none',
              }}
            >

              <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: pin.identifiedObject
                  ? (isActive ? '#059669' : '#10b981')
                  : (isActive ? '#1d4ed8' : '#2563eb'),
                color: '#fff',
                fontSize: 13, fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: isActive
                  ? `0 0 0 3px ${pin.identifiedObject ? 'rgba(16,185,129,0.3)' : 'rgba(37,99,235,0.3)'}, 0 4px 12px ${pin.identifiedObject ? 'rgba(16,185,129,0.4)' : 'rgba(37,99,235,0.4)'}`
                  : `0 2px 8px ${pin.identifiedObject ? 'rgba(16,185,129,0.35)' : 'rgba(37,99,235,0.35)'}`,
                transition: isDragging ? 'none' : 'all 0.15s',
                border: '2px solid #fff',
                pointerEvents: 'none',
              }}>
                {pin.identifying ? <Loader2 size={14} className="anim-spin" /> : i + 1}
              </div>

              {/* 识别出的物体名标签 — 始终显示 */}
              {!isDragging && (
                <div style={{
                  position: 'absolute', top: 32, left: '50%', transform: 'translateX(-50%)',
                  whiteSpace: 'nowrap',
                  padding: '2px 8px', borderRadius: 999,
                  background: pin.identifying
                    ? 'rgba(37,99,235,0.85)'
                    : pin.identifiedObject
                      ? '#059669'
                      : 'rgba(113,113,122,0.7)',
                  color: '#fff',
                  fontSize: 10, fontWeight: 700,
                  boxShadow: isActive
                    ? '0 2px 8px rgba(5,150,105,0.4)'
                    : '0 1px 4px rgba(0,0,0,0.15)',
                  pointerEvents: 'none',
                  opacity: isActive ? 1 : 0.85,
                  transition: 'opacity 0.2s, background 0.3s',
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  {pin.identifying ? (
                    <>
                      <Loader2 size={9} className="anim-spin" />
                      识别中...
                    </>
                  ) : pin.identifiedObject ? (
                    <>📍 {pin.identifiedObject.label}</>
                  ) : (
                    <>{pin.positionDesc}</>
                  )}
                </div>
              )}

              {/* 脉冲动画（活跃标记） */}
              {isActive && !isDragging && (
                <div style={{
                  position: 'absolute', inset: -6,
                  borderRadius: '50%',
                  border: `2px solid ${pin.identifiedObject ? 'rgba(16,185,129,0.4)' : 'rgba(37,99,235,0.4)'}`,
                  animation: 'markPulse 1.5s infinite',
                  pointerEvents: 'none',
                }} />
              )}

              {/* 已有指令的指示标签 */}
              {pin.instruction.trim() && (
                <div style={{
                  position: 'absolute', top: -6, right: -6,
                  width: 14, height: 14, borderRadius: '50%',
                  background: '#f59e0b', border: '2px solid #fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  pointerEvents: 'none',
                }}>
                  <span style={{ fontSize: 8, color: '#fff', fontWeight: 800 }}>✓</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

        {/* Overlay 素材层（Logo/贴图拖拽） */}
        {canvasOverlays.filter(o => o.visible).map(overlay => {
          const isOvActive = activeOverlay === overlay.id;
          const isDragOv = draggingOverlay === overlay.id;
          return (
            <div
              key={overlay.id}
              onMouseDown={(e) => {
                if (markMode) return;
                e.stopPropagation();
                e.preventDefault();
                setActiveOverlay(overlay.id);
                setDraggingOverlay(overlay.id);
                const startMX = e.clientX;
                const startMY = e.clientY;
                const startRx = overlay.rx;
                const startRy = overlay.ry;
                const imgW = imgSize.w * scale;
                const imgH = imgSize.h * scale;

                const onMove = (me: MouseEvent) => {
                  const dx = me.clientX - startMX;
                  const dy = me.clientY - startMY;
                  const newRx = Math.max(0, Math.min(1 - overlay.rw, startRx + dx / imgW));
                  const newRy = Math.max(0, Math.min(1 - overlay.rh, startRy + dy / imgH));
                  updateCanvasOverlay(overlay.id, { rx: newRx, ry: newRy });
                };
                const onUp = () => {
                  setDraggingOverlay(null);
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              style={{
                position: 'absolute',
                left: `${overlay.rx * 100}%`,
                top: `${overlay.ry * 100}%`,
                width: `${overlay.rw * 100}%`,
                height: `${overlay.rh * 100}%`,
                cursor: isDragOv ? 'grabbing' : 'grab',
                zIndex: 8,
                border: isOvActive ? '2px solid #8b5cf6' : '2px solid transparent',
                borderRadius: 4,
                boxShadow: isOvActive ? '0 0 12px rgba(139,92,246,0.3)' : 'none',
                transition: isDragOv ? 'none' : 'border 0.15s, box-shadow 0.15s',
                transform: overlay.rotation ? `rotate(${overlay.rotation}deg)` : undefined,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={overlay.imageData}
                alt={overlay.label}
                draggable={false}
                style={{
                  width: '100%', height: '100%',
                  objectFit: 'contain',
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              />
              {/* 尺寸调整手柄（右下角） */}
              {isOvActive && (
                <div
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const startMX = e.clientX;
                    const startRw = overlay.rw;
                    const startRh = overlay.rh;
                    const imgW = imgSize.w * scale;
                    const aspect = startRw / startRh;

                    const onMove = (me: MouseEvent) => {
                      const dx = me.clientX - startMX;
                      const newRw = Math.max(0.02, Math.min(1 - overlay.rx, startRw + dx / imgW));
                      const newRh = newRw / aspect;
                      updateCanvasOverlay(overlay.id, { rw: newRw, rh: newRh });
                    };
                    const onUp = () => {
                      window.removeEventListener('mousemove', onMove);
                      window.removeEventListener('mouseup', onUp);
                    };
                    window.addEventListener('mousemove', onMove);
                    window.addEventListener('mouseup', onUp);
                  }}
                  style={{
                    position: 'absolute', right: -4, bottom: -4,
                    width: 10, height: 10, borderRadius: 2,
                    background: '#8b5cf6', border: '1px solid #fff',
                    cursor: 'nwse-resize', zIndex: 10,
                  }}
                />
              )}
              {/* 标签 */}
              {isOvActive && (
                <div style={{
                  position: 'absolute', top: -16, left: 0,
                  padding: '0 4px', borderRadius: 3,
                  background: '#8b5cf6', color: '#fff',
                  fontSize: 8, fontWeight: 700, whiteSpace: 'nowrap',
                }}>
                  {overlay.label}
                </div>
              )}
            </div>
          );
        })}

        {/* 文字层（可编辑 text overlays）*/}
        {textOverlays.filter(t => t.visible).map(txt => {
          const isActive = activeTextOverlay === txt.id;
          const isDrag = draggingText === txt.id;
          return (
            <div
              key={txt.id}
              onMouseDown={(e) => {
                if (markMode || txt.editing) return;
                e.stopPropagation();
                e.preventDefault();
                setActiveTextOverlay(txt.id);
                setDraggingText(txt.id);
                const startMX = e.clientX;
                const startMY = e.clientY;
                const startRx = txt.rx;
                const startRy = txt.ry;
                const imgW = imgSize.w * scale;
                const imgH = imgSize.h * scale;
                const onMove = (me: MouseEvent) => {
                  const dx = me.clientX - startMX;
                  const dy = me.clientY - startMY;
                  updateTextOverlay(txt.id, {
                    rx: Math.max(0, Math.min(1 - txt.rw, startRx + dx / imgW)),
                    ry: Math.max(0, Math.min(1 - txt.rh, startRy + dy / imgH)),
                  });
                };
                const onUp = () => {
                  setDraggingText(null);
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setActiveTextOverlay(txt.id);
                updateTextOverlay(txt.id, { editing: true });
              }}
              style={{
                position: 'absolute',
                left: `${txt.rx * 100}%`,
                top: `${txt.ry * 100}%`,
                width: `${txt.rw * 100}%`,
                minHeight: `${txt.rh * 100}%`,
                cursor: txt.editing ? 'text' : (isDrag ? 'grabbing' : 'grab'),
                zIndex: 9,
                border: isActive ? '1.5px dashed #f59e0b' : '1px dashed transparent',
                borderRadius: 2,
                background: txt.editing ? 'rgba(255,255,255,0.1)' : 'transparent',
                transition: isDrag ? 'none' : 'border 0.15s',
                display: 'flex', alignItems: 'center', justifyContent:
                  txt.textAlign === 'center' ? 'center' :
                  txt.textAlign === 'right' ? 'flex-end' : 'flex-start',
                padding: '0 2px',
              }}
            >
              {txt.editing ? (
                <textarea
                  autoFocus
                  value={txt.text}
                  onChange={(e) => updateTextOverlay(txt.id, { text: e.target.value })}
                  onBlur={() => updateTextOverlay(txt.id, { editing: false })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') updateTextOverlay(txt.id, { editing: false });
                  }}
                  style={{
                    width: '100%', height: '100%',
                    background: 'transparent', border: 'none', outline: 'none',
                    resize: 'none', overflow: 'hidden',
                    color: txt.color,
                    fontSize: `${txt.fontSize * (imgSize.h * scale) / 100}px`,
                    fontWeight: txt.fontWeight === 'bold' ? 700 : 400,
                    textAlign: txt.textAlign,
                    fontFamily: 'inherit', lineHeight: 1.2,
                  }}
                />
              ) : (
                <span
                  style={{
                    color: txt.color,
                    fontSize: `${txt.fontSize * (imgSize.h * scale) / 100}px`,
                    fontWeight: txt.fontWeight === 'bold' ? 700 : 400,
                    textAlign: txt.textAlign,
                    lineHeight: 1.2,
                    pointerEvents: 'none',
                    userSelect: 'none',
                    textShadow: '0 1px 3px rgba(0,0,0,0.5)',
                    width: '100%',
                  }}
                >
                  {txt.text}
                </span>
              )}
              {/* 活跃标签 */}
              {isActive && !txt.editing && (
                <div style={{
                  position: 'absolute', top: -16, left: 0,
                  padding: '0 4px', borderRadius: 3,
                  background: '#f59e0b', color: '#fff',
                  fontSize: 8, fontWeight: 700, whiteSpace: 'nowrap',
                }}>
                  文字 - 双击编辑
                </div>
              )}
            </div>
          );
        })}

      {/* 编辑中遮罩 */}
      {markEditing && (
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(249,250,251,0.8)', zIndex: 30,
          backdropFilter: 'blur(4px)',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div className="anim-spin" style={{
              width: 36, height: 36, margin: '0 auto 12px',
              border: '3px solid #dbeafe', borderTopColor: '#2563eb', borderRadius: '50%',
            }} />
            <p style={{ fontSize: 14, fontWeight: 700, color: '#1e40af' }}>
              {aiAction === 'remove-bg' ? '🪄 AI 正在移除背景...' :
               aiAction === 'replace-bg' ? '🖼️ AI 正在替换背景...' :
               aiAction === 'outpaint' ? '🔲 AI 正在扩展画布...' :
               aiAction === 'erase' ? '🧹 AI 正在智能擦除...' :
               aiAction === 'style' ? '🎨 AI 正在迁移风格...' :
               textSeparating ? '🔤 AI 正在分离文字层...' : '✨ AI 正在编辑标记区域...'}
            </p>
            <p style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>
              {aiAction === 'remove-bg' ? '精准分离主体，生成纯白背景' :
               aiAction === 'replace-bg' ? '保留主体细节，融合新场景光影' :
               aiAction === 'outpaint' ? '分析画面边缘，生成连贯扩展内容' :
               aiAction === 'erase' ? '识别目标区域，自然填充周围环境' :
               aiAction === 'style' ? '保持构图不变，应用艺术风格变换' :
               textSeparating ? 'OCR 识别 → 无文字图生成 → 文字层覆盖' : 'Nano Banana 2 语义理解中，保持画面整体一致性'}
            </p>
          </div>
        </div>
      )}

      {/* Mark 编辑面板已迁移到左侧 LayerTree 中 */}

      {/* 底部工具栏 */}
      <div
        data-toolbar
        style={{
          position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
          display: 'flex', alignItems: 'center', gap: 4,
          padding: 4, borderRadius: 12,
          background: '#fff', border: '1px solid #e4e4e7',
          boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
          zIndex: 20,
        }}
      >
        {/* Mark 模式切换 */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMarkMode(!markMode);
          }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 4, padding: '6px 14px', borderRadius: 8,
            border: 'none',
            background: markMode ? '#2563eb' : 'transparent',
            color: markMode ? '#fff' : '#71717a',
            fontWeight: 600, fontSize: 11,
            cursor: 'pointer', transition: 'all 0.15s',
            height: 32,
          }}
          title="Mark 标记模式 (M)"
        >
          {markMode ? <Crosshair size={14} /> : <MousePointer size={14} />}
          <span>Mark</span>
          {markPins.length > 0 && (
            <span style={{
              fontSize: 9, fontWeight: 800, padding: '0 5px',
              borderRadius: 999, lineHeight: '16px',
              background: markMode ? 'rgba(255,255,255,0.25)' : '#2563eb',
              color: '#fff',
            }}>
              {markPins.length}
            </span>
          )}
        </button>

        {/* 打开编辑面板 */}
        {markPins.length > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMarkPanel(!showMarkPanel);
            }}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 4, padding: '6px 12px', borderRadius: 8,
              border: 'none',
              background: showMarkPanel ? '#1d4ed8' : '#3b82f6',
              color: '#fff',
              fontSize: 10, fontWeight: 600,
              cursor: 'pointer', transition: 'all 0.15s',
              height: 32,
            }}
            title="编辑面板"
          >
            <Paintbrush size={12} />
            <span>编辑</span>
          </button>
        )}

        <div style={{ width: 1, height: 20, background: '#f4f4f5' }} />

        <button onClick={(e) => { e.stopPropagation(); handleZoom(0.15); }} style={toolBtnStyle} title="放大">
          <ZoomIn size={15} />
        </button>
        <span style={{ fontSize: 11, fontWeight: 600, color: '#71717a', minWidth: 36, textAlign: 'center' }}>
          {Math.round(scale * 100)}%
        </span>
        <button onClick={(e) => { e.stopPropagation(); handleZoom(-0.15); }} style={toolBtnStyle} title="缩小">
          <ZoomOut size={15} />
        </button>
        <button onClick={(e) => { e.stopPropagation(); handleReset(); }} style={toolBtnStyle} title="重置">
          <RotateCcw size={14} />
        </button>
      </div>


      {/* Mark 顶部提示条 */}
      {markMode && (
        <div style={{
          position: 'absolute', top: 60, left: '50%', transform: 'translateX(-50%)',
          padding: '8px 20px', borderRadius: 999,
          background: '#2563eb', color: '#fff',
          fontSize: 12, fontWeight: 600,
          boxShadow: '0 4px 16px rgba(37,99,235,0.3)',
          zIndex: 20, whiteSpace: 'nowrap',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <Plus size={14} />
          点击放置标记 · 拖拽框选范围（{markPins.length}/10）
          <span style={{ opacity: 0.6, fontSize: 10 }}>按 M 切换 · Esc 退出</span>
          {markPins.length > 0 && (
            <button
              onClick={(e) => { e.stopPropagation(); clearPins(); }}
              style={{
                marginLeft: 4, padding: '2px 8px', borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.4)', background: 'transparent',
                color: '#fff', fontSize: 10, fontWeight: 600, cursor: 'pointer',
              }}
            >
              清除
            </button>
          )}
        </div>
      )}

      {/* 脉冲动画 CSS */}
      <style>{`
        @keyframes markPulse {
          0% { transform: scale(1); opacity: 0.8; }
          50% { transform: scale(1.4); opacity: 0; }
          100% { transform: scale(1); opacity: 0; }
        }
      `}</style>

      {/* M3.6: BatchStrategySelector 弹层 — Mark 提交前显示成本预算 */}
      {batchSelectorOpen && (
        <BatchStrategySelector
          count={batchSelectorCount}
          title="Mark 重绘批量策略"
          onCancel={() => setBatchSelectorOpen(false)}
          onConfirm={handleBatchPlanConfirm}
        />
      )}
    </div>
  );
}

const toolBtnStyle: React.CSSProperties = {
  width: 32, height: 32, borderRadius: 8,
  border: 'none', background: 'transparent',
  cursor: 'pointer', display: 'flex',
  alignItems: 'center', justifyContent: 'center',
  color: '#71717a', transition: 'all 0.15s',
};
