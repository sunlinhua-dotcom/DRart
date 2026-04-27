'use client';

import { useState, useCallback, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore, ELEMENT_COLORS } from '@/lib/store';
import {
  Eye, EyeOff, Lock, Unlock, ChevronDown, ChevronRight,
  Layers, GripVertical, Image as ImageIcon, Type, Square,
  Crosshair, Trash2, ImagePlus, Send, Upload, Wand2,
  Sparkles, ImageOff, Expand, Eraser, Palette,
} from 'lucide-react';
import type { CanvasOverlay } from '@/lib/store';
import { STYLE_PRESETS, SCENE_PRESETS, OUTPAINT_DIRECTIONS } from '@/lib/style-presets';
import { useMarkActions } from './MarkActionsContext';

interface LayerItem {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  locked: boolean;
  color: string;
}

export default function LayerTree() {
  const {
    detectedElements, canvasImage, selectedElement, setSelectedElement,
    canvasMode, markPins, activePin, setActivePin, updateMarkPin,
    markMode,
    canvasOverlays, addCanvasOverlay, updateCanvasOverlay, removeCanvasOverlay,
    activeOverlay, setActiveOverlay,
    textOverlays, updateTextOverlay, removeTextOverlay, clearTextOverlays,
    activeTextOverlay, setActiveTextOverlay,
  } = useAppStore(useShallow(s => ({
    detectedElements: s.detectedElements, canvasImage: s.canvasImage,
    selectedElement: s.selectedElement, setSelectedElement: s.setSelectedElement,
    canvasMode: s.canvasMode, markPins: s.markPins, activePin: s.activePin, setActivePin: s.setActivePin,
    updateMarkPin: s.updateMarkPin,
    markMode: s.markMode,
    canvasOverlays: s.canvasOverlays, addCanvasOverlay: s.addCanvasOverlay,
    updateCanvasOverlay: s.updateCanvasOverlay, removeCanvasOverlay: s.removeCanvasOverlay,
    activeOverlay: s.activeOverlay, setActiveOverlay: s.setActiveOverlay,
    textOverlays: s.textOverlays, updateTextOverlay: s.updateTextOverlay,
    removeTextOverlay: s.removeTextOverlay, clearTextOverlays: s.clearTextOverlays,
    activeTextOverlay: s.activeTextOverlay, setActiveTextOverlay: s.setActiveTextOverlay,
  })));
  // P1-17: markActions 改从 Context 取
  const markActions = useMarkActions();
  const [lockedIds, setLockedIds] = useState<Set<string>>(new Set());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState(false);
  const [markCollapsed, setMarkCollapsed] = useState(false);
  const [overlayCollapsed, setOverlayCollapsed] = useState(true);
  const [textCollapsed, setTextCollapsed] = useState(true);
  const [textSeparating, setTextSeparating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 全局指令(应用到所有 Pin)
  const [globalInstruction, setGlobalInstruction] = useState('');
  const applyGlobalToAllPins = useCallback(() => {
    if (!globalInstruction.trim()) return;
    markPins.forEach(p => markActions.updateInstruction?.(p.id, globalInstruction));
  }, [globalInstruction, markPins, markActions]);
  // AI 工具组状态
  const [aiToolsCollapsed, setAiToolsCollapsed] = useState(true);
  const [showSceneSelector, setShowSceneSelector] = useState(false);
  const [showStyleSelector, setShowStyleSelector] = useState(false);
  const [showOutpaintSelector, setShowOutpaintSelector] = useState(false);
  const [showEraseInput, setShowEraseInput] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [customSceneText, setCustomSceneText] = useState('');

  // 上传素材处理
  const handleUploadOverlay = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new window.Image();
      img.onload = () => {
        const aspectRatio = img.naturalWidth / img.naturalHeight;
        const rw = 0.15;
        const rh = rw / aspectRatio;
        const overlay: CanvasOverlay = {
          id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'logo',
          imageData: dataUrl,
          rx: 0.4, ry: 0.4,
          rw, rh,
          rotation: 0,
          label: file.name.replace(/\.[^.]+$/, ''),
          visible: true,
        };
        addCanvasOverlay(overlay);
        setActiveOverlay(overlay.id);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    // 重置 input 以便重复上传同一文件
    e.target.value = '';
  }, [addCanvasOverlay, setActiveOverlay]);

  const isSmartCanvas = canvasMode === 'smart';
  const hasValidInstructions = markPins.some(p => p.instruction.trim() || p.referenceImage);

  // 将检测到的元素转化为图层项
  const layers: LayerItem[] = useMemo(() => {
    const items: LayerItem[] = [];

    // 如果有画布图片，添加"背景"图层
    if (canvasImage) {
      items.push({
        id: '__background__',
        name: '画布背景',
        type: 'image',
        visible: !hiddenIds.has('__background__'),
        locked: true,
        color: 'rgba(120,120,120,0.3)',
      });
    }

    // 检测到的语义元素
    detectedElements.forEach((el, index) => {
      items.push({
        id: el.id,
        name: el.label,
        type: 'detected',
        visible: !hiddenIds.has(el.id),
        locked: lockedIds.has(el.id),
        color: ELEMENT_COLORS[index % ELEMENT_COLORS.length],
      });
    });

    return items;
  }, [canvasImage, detectedElements, hiddenIds, lockedIds]);

  const toggleLock = useCallback((id: string) => {
    setLockedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleVisible = useCallback((id: string) => {
    setHiddenIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectElement = useCallback((id: string) => {
    if (id === '__background__') {
      setSelectedElement(null);
      return;
    }
    const found = detectedElements.find(e => e.id === id);
    setSelectedElement(found ?? null);

  }, [detectedElements, setSelectedElement]);

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'image': return <ImageIcon size={14} />;
      case 'text': return <Type size={14} />;
      default: return <Square size={14} />;
    }
  };

  if (layers.length === 0 && markPins.length === 0 && canvasOverlays.length === 0) {
    return (
      <div style={{
        padding: '16px',
        color: '#a1a1aa',
        fontSize: '13px',
        textAlign: 'center',
      }}>
        <Layers size={24} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
        <p>暂无图层</p>
        <p style={{ fontSize: '11px', opacity: 0.6 }}>生成图片后进入智能画布识别元素</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* ============ Mark Pin 图层组 ============ */}
      {isSmartCanvas && (markPins.length > 0 || markMode) && (
        <>
          <button
            onClick={() => setMarkCollapsed(!markCollapsed)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              width: '100%', padding: '8px 12px',
              background: 'none', border: 'none', cursor: 'pointer',
              color: '#18181b', fontSize: '12px', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.5px',
            }}
          >
            {markCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            <Crosshair size={14} style={{ color: '#2563eb' }} />
            标记 ({markPins.length})
          </button>

          {!markCollapsed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
              {markPins.length === 0 && (
                <div style={{
                  padding: '8px 16px', fontSize: 11, color: '#a1a1aa',
                  fontStyle: 'italic',
                }}>
                  按 M 键 + 点击画布添加标记
                </div>
              )}

              {/* 全局指令:批量应用到所有 Pin */}
              {markPins.length > 1 && (
                <div style={{
                  margin: '4px 12px 8px',
                  padding: '8px',
                  background: 'rgba(38,128,235,0.06)',
                  border: '1px dashed var(--ps-accent)',
                  borderRadius: 4,
                  display: 'flex', flexDirection: 'column', gap: 6,
                }}>
                  <div style={{
                    fontSize: 10, fontWeight: 600, color: 'var(--ps-accent)',
                    letterSpacing: 0.5, textTransform: 'uppercase',
                  }}>
                    🎯 全局指令(应用到所有 {markPins.length} 个标记)
                  </div>
                  <textarea
                    value={globalInstruction}
                    onChange={(e) => setGlobalInstruction(e.target.value)}
                    placeholder="如「全部改成红色」「全部换成日系风格」"
                    rows={2}
                    style={{
                      width: '100%', padding: '5px 7px',
                      border: '1px solid var(--ps-border-soft)',
                      borderRadius: 3,
                      background: 'var(--ps-bg-app)',
                      color: 'var(--ps-text-primary)',
                      fontSize: 11, lineHeight: 1.5,
                      fontFamily: 'inherit',
                      resize: 'vertical', minHeight: 30, maxHeight: 100,
                    }}
                  />
                  <button
                    onClick={applyGlobalToAllPins}
                    disabled={!globalInstruction.trim()}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 3,
                      border: '1px solid var(--ps-accent)',
                      background: globalInstruction.trim() ? 'var(--ps-accent)' : 'transparent',
                      color: globalInstruction.trim() ? '#fff' : 'var(--ps-text-muted)',
                      fontSize: 10, fontWeight: 600,
                      cursor: globalInstruction.trim() ? 'pointer' : 'not-allowed',
                    }}
                  >
                    应用到所有 Pin →
                  </button>
                </div>
              )}
              {markPins.map((pin, i) => {
                const isActive = activePin === pin.id;
                const isRegion = pin.regionRx2 !== undefined && pin.regionRy2 !== undefined;
                const label = pin.identifiedObject?.label || pin.positionDesc || `标记 ${i + 1}`;
                // region pin 用矩形指示，point pin 用圆形（保持原样）
                const indicatorBg = isRegion ? '#a855f7' : (pin.identifiedObject ? '#10b981' : '#2563eb');
                const indicatorRadius = isRegion ? 3 : '50%';
                return (
                  <div key={pin.id}>
                    {/* Pin 行 */}
                    <div
                      onClick={() => setActivePin(isActive ? null : pin.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '6px 12px',
                        background: isActive ? '#eff6ff' : 'transparent',
                        borderLeft: isActive ? '3px solid #2563eb' : '3px solid transparent',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                        fontSize: '12px',
                      }}
                    >
                      {/* 编号指示：region pin 矩形 / point pin 圆形 */}
                      <div
                        title={isRegion ? '框选范围' : '点击标记'}
                        style={{
                          width: 18, height: 18,
                          borderRadius: indicatorRadius,
                          background: indicatorBg,
                          color: '#fff', fontSize: 10, fontWeight: 800,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0,
                          border: isRegion ? '1px solid rgba(255,255,255,0.3)' : 'none',
                          boxShadow: isRegion ? '0 0 0 1px #a855f7' : 'none',
                        }}>
                        {i + 1}
                      </div>

                      {/* 名称 */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 11, fontWeight: 600,
                          color: pin.identifiedObject ? '#059669' : '#3f3f46',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {label}
                        </div>
                        {/* region: 显示矩形尺寸；point: 显示指令预览 */}
                        {isRegion ? (
                          <div style={{
                            fontSize: 9, color: '#a855f7', marginTop: 1,
                            display: 'flex', alignItems: 'center', gap: 4,
                          }}>
                            <span style={{
                              display: 'inline-block',
                              width: 8, height: 6,
                              border: '1px solid #a855f7',
                              borderRadius: 1,
                            }} />
                            框选 {Math.round(((pin.regionRx2 || 0) - pin.rx) * 100)}% × {Math.round(((pin.regionRy2 || 0) - pin.ry) * 100)}%
                            {pin.instruction && ` · ${pin.instruction.slice(0, 16)}`}
                          </div>
                        ) : pin.instruction && !isActive ? (
                          <div style={{
                            fontSize: 9, color: 'var(--ps-text-muted)', marginTop: 1,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>
                            {pin.instruction}
                          </div>
                        ) : null}
                      </div>

                      {/* SAM 状态 */}
                      <div
                        style={{
                          width: 6, height: 6, borderRadius: '50%',
                          background: pin.useSAM ? '#10b981' : '#d4d4d8',
                          flexShrink: 0,
                        }}
                        title={pin.useSAM ? '精准分割' : '自由编辑'}
                      />

                      {/* 删除按钮 */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          markActions.removePin?.(pin.id);
                        }}
                        style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          padding: '2px', borderRadius: '4px',
                          color: 'var(--ps-text-muted)', opacity: 0.5, flexShrink: 0,
                        }}
                        title="删除标记"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>

                    {/* === 选中后展开:指令输入 + 参考图 + SAM === */}
                    {isActive && (
                      <div style={{
                        margin: '4px 12px 10px 32px',
                        padding: '10px',
                        background: 'var(--ps-bg-panel-alt)',
                        border: '1px solid var(--ps-border-soft)',
                        borderRadius: 4,
                        display: 'flex', flexDirection: 'column', gap: 8,
                      }}>
                        {/* AI 范围采用按钮 — 仅 region pin 且 AI 推荐范围跟用户标的不一致时显示 */}
                        {isRegion && pin.identifiedObject?.box2d && (() => {
                          const b = pin.identifiedObject.box2d;
                          const aiX1 = b[1] / 1000, aiY1 = b[0] / 1000, aiX2 = b[3] / 1000, aiY2 = b[2] / 1000;
                          const userX1 = pin.rx, userY1 = pin.ry, userX2 = pin.regionRx2!, userY2 = pin.regionRy2!;
                          const ix1 = Math.max(aiX1, userX1), iy1 = Math.max(aiY1, userY1);
                          const ix2 = Math.min(aiX2, userX2), iy2 = Math.min(aiY2, userY2);
                          const interArea = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
                          const aiArea = (aiX2 - aiX1) * (aiY2 - aiY1);
                          const userArea = (userX2 - userX1) * (userY2 - userY1);
                          const iou = interArea / (aiArea + userArea - interArea);
                          if (iou > 0.6) return null;  // 重合度高就不显示按钮
                          return (
                            <button
                              onClick={() => updateMarkPin?.(pin.id, {
                                rx: aiX1, ry: aiY1, regionRx2: aiX2, regionRy2: aiY2,
                              })}
                              style={{
                                padding: '5px 8px',
                                border: '1px dashed rgba(16,185,129,0.6)',
                                background: 'rgba(16,185,129,0.08)',
                                color: '#10b981',
                                fontSize: 10, fontWeight: 600,
                                borderRadius: 3, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                              }}
                              title="AI 识别到主体的精确边界跟你标的范围不同,点击采用 AI 推荐"
                            >
                              ⤴ 采用 AI 推荐范围(更精确)
                            </button>
                          );
                        })()}

                        {/* 指令输入框 */}
                        <textarea
                          value={pin.instruction || ''}
                          onChange={(e) => markActions.updateInstruction?.(pin.id, e.target.value)}
                          placeholder="想怎么改这块区域?如「换成红色」「换成参考图里的样子」"
                          rows={2}
                          style={{
                            width: '100%', padding: '6px 8px',
                            border: '1px solid var(--ps-border-soft)',
                            borderRadius: 3,
                            background: 'var(--ps-bg-app)',
                            color: 'var(--ps-text-primary)',
                            fontSize: 12, lineHeight: 1.5,
                            fontFamily: 'inherit',
                            resize: 'vertical', minHeight: 36, maxHeight: 120,
                          }}
                        />

                        {/* 参考图区 */}
                        {pin.referenceImage ? (
                          <div style={{
                            display: 'flex', gap: 8, alignItems: 'center',
                            padding: 4,
                            background: 'var(--ps-bg-app)',
                            border: '1px solid var(--ps-border-soft)',
                            borderRadius: 3,
                          }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={pin.referenceImage}
                              alt="参考"
                              style={{
                                width: 48, height: 48, objectFit: 'cover',
                                borderRadius: 2, flexShrink: 0,
                              }}
                            />
                            <div style={{ flex: 1, fontSize: 10, color: 'var(--ps-text-secondary)' }}>
                              已上传参考图<br />
                              <span style={{ color: 'var(--ps-text-muted)' }}>AI 会用此图替换框中区域</span>
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); markActions.removeImage?.(pin.id); }}
                              style={{
                                padding: '4px 8px',
                                border: '1px solid var(--ps-border-soft)',
                                background: 'transparent',
                                color: 'var(--ps-danger, #E34850)',
                                fontSize: 10,
                                borderRadius: 3, cursor: 'pointer',
                              }}
                            >
                              移除
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => { e.stopPropagation(); markActions.uploadImage?.(pin.id); }}
                            style={{
                              padding: '6px 10px',
                              border: '1px dashed var(--ps-border-soft)',
                              background: 'transparent',
                              color: 'var(--ps-text-secondary)',
                              fontSize: 11, cursor: 'pointer', borderRadius: 3,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                            }}
                          >
                            <Upload size={11} />
                            上传参考图(可选 · 替换框中内容)
                          </button>
                        )}

                        {/* 控制行:SAM 开关 + 提示 */}
                        <div style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          fontSize: 10, color: 'var(--ps-text-muted)',
                        }}>
                          {/* SAM 状态:useSAM=true → 绿色"SAM 精准";否则灰色矩形/圆形 mask */}
                          {pin.useSAM ? (
                            <button
                              onClick={(e) => { e.stopPropagation(); markActions.toggleSAM?.(pin.id); }}
                              style={{
                                padding: '3px 8px',
                                border: '1px solid #10b981',
                                background: 'rgba(16,185,129,0.12)',
                                color: '#10b981',
                                fontSize: 10, fontWeight: 600, cursor: 'pointer', borderRadius: 3,
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                              }}
                              title="点击切换为矩形 mask"
                            >
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                              SAM 精准分割
                            </button>
                          ) : (
                            <span
                              style={{
                                padding: '3px 8px',
                                border: '1px solid var(--ps-border-soft)',
                                background: 'transparent',
                                color: 'var(--ps-text-secondary)',
                                fontSize: 10, fontWeight: 600, borderRadius: 3,
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                              }}
                              title={isRegion ? '框选区域用矩形 mask' : 'SAM 未就绪 / 未启用,用圆形 mask'}
                            >
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--ps-text-muted)' }} />
                              {isRegion ? '矩形 mask' : '圆形 mask'}
                            </span>
                          )}
                          <span>共 {markPins.length}/10 个标记</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============ 图层(背景 + 检测元素) ============ */}
      {layers.length > 0 && (
        <>
          <button
            onClick={() => setCollapsed(!collapsed)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              width: '100%', padding: '8px 12px',
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--ps-text-secondary)', fontSize: '11px', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.5px',
              marginTop: 4,
            }}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            <Layers size={14} />
            图层 ({layers.length})
          </button>
          {!collapsed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
              {layers.map((layer) => {
                const isSelected = selectedElement?.id === layer.id;
                return (
                  <div
                    key={layer.id}
                    onClick={() => layer.id !== '__background__' && setSelectedElement(detectedElements.find(e => e.id === layer.id) ?? null)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '5px 12px',
                      background: isSelected ? 'var(--ps-accent-soft, #eff6ff)' : 'transparent',
                      borderLeft: isSelected ? '3px solid var(--ps-accent, #2563eb)' : '3px solid transparent',
                      cursor: layer.id === '__background__' ? 'default' : 'pointer',
                      fontSize: 12,
                    }}
                  >
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleVisible(layer.id); }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-secondary)' }}
                      title={layer.visible ? '隐藏' : '显示'}
                    >
                      {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleLock(layer.id); }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-secondary)' }}
                      title={layer.locked ? '解锁' : '锁定'}
                    >
                      {layer.locked ? <Lock size={12} /> : <Unlock size={12} />}
                    </button>
                    <span style={{
                      width: 10, height: 10, borderRadius: 2,
                      background: layer.color, flexShrink: 0,
                      border: '1px solid rgba(255,255,255,0.2)',
                    }} />
                    <span style={{
                      flex: 1, overflow: 'hidden',
                      textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      color: 'var(--ps-text-primary)',
                    }}>
                      {layer.name}
                    </span>
                    {layer.type === 'image' && <ImageIcon size={11} style={{ color: 'var(--ps-text-muted)' }} />}
                    {layer.type === 'detected' && <Square size={11} style={{ color: 'var(--ps-text-muted)' }} />}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ============ Overlay 素材层(Logo / Sticker) ============ */}
      {/* 外层用 div role=button 避免 button-in-button hydration error */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOverlayCollapsed(!overlayCollapsed)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setOverlayCollapsed(!overlayCollapsed); }}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          width: '100%', padding: '8px 12px',
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--ps-text-secondary)', fontSize: '11px', fontWeight: 600,
          textTransform: 'uppercase', letterSpacing: '0.5px',
          marginTop: 4,
          userSelect: 'none',
        }}
      >
        {overlayCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        <ImagePlus size={14} />
        素材 ({canvasOverlays.length})
        <button
          onClick={(e) => { e.stopPropagation(); handleUploadOverlay(); }}
          style={{
            marginLeft: 'auto', padding: '2px 8px',
            background: 'var(--ps-accent)', color: '#fff',
            border: 'none', borderRadius: 3,
            fontSize: 10, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 3,
          }}
          title="上传 Logo / 贴图"
        >
          <Upload size={10} /> 上传
        </button>
      </div>
      {!overlayCollapsed && canvasOverlays.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {canvasOverlays.map((ov) => {
            const isActive = activeOverlay === ov.id;
            return (
              <div
                key={ov.id}
                onClick={() => setActiveOverlay(isActive ? null : ov.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 12px',
                  background: isActive ? 'var(--ps-accent-soft)' : 'transparent',
                  borderLeft: isActive ? '3px solid var(--ps-accent)' : '3px solid transparent',
                  cursor: 'pointer', fontSize: 11,
                }}
              >
                <button
                  onClick={(e) => { e.stopPropagation(); updateCanvasOverlay(ov.id, { visible: !ov.visible }); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-secondary)' }}
                  title={ov.visible ? '隐藏' : '显示'}
                >
                  {ov.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ov.imageData} alt="" style={{ width: 18, height: 18, objectFit: 'contain', borderRadius: 2, background: '#fff', flexShrink: 0 }} />
                <span style={{
                  flex: 1, overflow: 'hidden',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  color: 'var(--ps-text-primary)',
                }}>
                  {ov.label}
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeCanvasOverlay(ov.id); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-muted)', opacity: 0.5 }}
                  title="删除"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ============ 文字层(OCR 分离) ============ */}
      {/* 同 #素材组:外层用 div role=button 避免嵌套 button */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setTextCollapsed(!textCollapsed)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setTextCollapsed(!textCollapsed); }}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          width: '100%', padding: '8px 12px',
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--ps-text-secondary)', fontSize: '11px', fontWeight: 600,
          textTransform: 'uppercase', letterSpacing: '0.5px',
          marginTop: 4,
          userSelect: 'none',
        }}
      >
        {textCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        <Type size={14} />
        文字层 ({textOverlays.length})
        {textOverlays.length > 0 && (
          <button
            onClick={(e) => { e.stopPropagation(); clearTextOverlays(); }}
            style={{
              marginLeft: 'auto', padding: '2px 8px',
              background: 'transparent', color: 'var(--ps-danger)',
              border: '1px solid var(--ps-border-soft)', borderRadius: 3,
              fontSize: 10, cursor: 'pointer',
            }}
          >
            清空
          </button>
        )}
      </div>
      {!textCollapsed && textOverlays.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {textOverlays.map((t) => {
            const isActive = activeTextOverlay === t.id;
            return (
              <div
                key={t.id}
                onClick={() => setActiveTextOverlay(isActive ? null : t.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 12px',
                  background: isActive ? 'var(--ps-accent-soft)' : 'transparent',
                  borderLeft: isActive ? '3px solid var(--ps-accent)' : '3px solid transparent',
                  cursor: 'pointer', fontSize: 11,
                }}
              >
                <button
                  onClick={(e) => { e.stopPropagation(); updateTextOverlay(t.id, { visible: !t.visible }); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-secondary)' }}
                  title={t.visible ? '隐藏' : '显示'}
                >
                  {t.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                </button>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: t.color, flexShrink: 0, border: '1px solid rgba(0,0,0,0.2)' }} />
                <span style={{
                  flex: 1, overflow: 'hidden',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  color: 'var(--ps-text-primary)',
                  fontWeight: t.fontWeight === 'bold' ? 600 : 400,
                }}>
                  {t.text || '(空文字)'}
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeTextOverlay(t.id); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--ps-text-muted)', opacity: 0.5 }}
                  title="删除"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ============ AI 工具组(场景 / 风格 / 扩展 / 擦除) ============ */}
      {canvasImage && (
        <>
          <button
            onClick={() => setAiToolsCollapsed(!aiToolsCollapsed)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              width: '100%', padding: '8px 12px',
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--ps-text-secondary)', fontSize: '11px', fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.5px',
              marginTop: 4,
            }}
          >
            {aiToolsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            <Wand2 size={14} />
            AI 工具
          </button>
          {!aiToolsCollapsed && (
            <div style={{ padding: '4px 12px 8px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {/* 主按钮:换景 / 风格 / 扩展 / 擦除 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                <button
                  onClick={() => { setShowSceneSelector(s => !s); setShowStyleSelector(false); setShowOutpaintSelector(false); setShowEraseInput(false); }}
                  style={aiBtnStyle(showSceneSelector)}
                  title="替换场景"
                >
                  <Sparkles size={11} /> 换景
                </button>
                <button
                  onClick={() => { setShowStyleSelector(s => !s); setShowSceneSelector(false); setShowOutpaintSelector(false); setShowEraseInput(false); }}
                  style={aiBtnStyle(showStyleSelector)}
                  title="风格迁移"
                >
                  <Palette size={11} /> 风格
                </button>
                <button
                  onClick={() => { setShowOutpaintSelector(s => !s); setShowSceneSelector(false); setShowStyleSelector(false); setShowEraseInput(false); }}
                  style={aiBtnStyle(showOutpaintSelector)}
                  title="画布扩展"
                >
                  <Expand size={11} /> 扩展
                </button>
                <button
                  onClick={() => { setShowEraseInput(s => !s); setShowSceneSelector(false); setShowStyleSelector(false); setShowOutpaintSelector(false); }}
                  style={aiBtnStyle(showEraseInput)}
                  title="智能擦除"
                >
                  <Eraser size={11} /> 擦除
                </button>
              </div>

              {/* 场景选择器(展开) */}
              {showSceneSelector && (
                <div style={subPanelStyle}>
                  <div style={subLabelStyle}>选择场景</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    {SCENE_PRESETS.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => markActions.replaceBackground?.(s.prefix)}
                        style={presetBtnStyle}
                        title={s.description}
                      >
                        <span>{s.emoji}</span> {s.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <input
                      value={customSceneText}
                      onChange={(e) => setCustomSceneText(e.target.value)}
                      placeholder="或输入自定义场景描述…"
                      style={inputStyle}
                    />
                    <button
                      onClick={() => customSceneText.trim() && markActions.replaceBackground?.(customSceneText.trim())}
                      disabled={!customSceneText.trim()}
                      style={{ ...applyBtnStyle, marginTop: 4 }}
                    >
                      <Send size={10} /> 应用
                    </button>
                  </div>
                </div>
              )}

              {/* 风格选择器 */}
              {showStyleSelector && (
                <div style={subPanelStyle}>
                  <div style={subLabelStyle}>选择风格</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    {STYLE_PRESETS.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => markActions.applyStyle?.(s.prefix)}
                        style={presetBtnStyle}
                        title={s.description}
                      >
                        <span>{s.emoji}</span> {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 扩展方向 */}
              {showOutpaintSelector && (
                <div style={subPanelStyle}>
                  <div style={subLabelStyle}>选择扩展方向</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 }}>
                    {OUTPAINT_DIRECTIONS.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => markActions.outpaint?.(d.id, String(d.defaultRatio))}
                        style={presetBtnStyle}
                        title={d.label}
                      >
                        {d.icon}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 擦除输入 */}
              {showEraseInput && (
                <div style={subPanelStyle}>
                  <div style={subLabelStyle}>描述要擦除的元素</div>
                  <input
                    value={eraseText}
                    onChange={(e) => setEraseText(e.target.value)}
                    placeholder="例如:背景里的红色车"
                    style={inputStyle}
                  />
                  <button
                    onClick={() => eraseText.trim() && markActions.eraseObject?.(eraseText.trim())}
                    disabled={!eraseText.trim()}
                    style={{ ...applyBtnStyle, marginTop: 4 }}
                  >
                    <Eraser size={10} /> 擦除
                  </button>
                </div>
              )}

              {/* OCR 文字分离 */}
              <button
                onClick={async () => {
                  setTextSeparating(true);
                  try { await markActions.textSeparate?.(); } finally { setTextSeparating(false); }
                }}
                disabled={textSeparating}
                style={{ ...aiBtnStyle(false), marginTop: 4, justifyContent: 'center' }}
                title="把图中文字识别出来变成可编辑文字层"
              >
                {textSeparating ? <Loader2Hint /> : <Type size={11} />}
                {textSeparating ? '识别中…' : '文字分离 (OCR)'}
              </button>

              {/* 提交编辑入口已统一到 SmartCanvas 顶部 Mark 状态栏(避免重复按钮) */}
            </div>
          )}
        </>
      )}

      {/* 隐藏的文件 input(用于上传 overlay) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
    </div>
  );
}

// ─── 局部样式工厂 ─────────────────────────────
function aiBtnStyle(active: boolean): React.CSSProperties {
  return {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '5px 8px', borderRadius: 3,
    background: active ? 'var(--ps-accent-soft)' : 'var(--ps-bg-panel-alt)',
    border: `1px solid ${active ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
    color: active ? 'var(--ps-accent)' : 'var(--ps-text-primary)',
    fontSize: 11, cursor: 'pointer',
  };
}

const subPanelStyle: React.CSSProperties = {
  padding: 6, borderRadius: 3,
  background: 'var(--ps-bg-panel-alt)',
  border: '1px solid var(--ps-border-soft)',
};

const subLabelStyle: React.CSSProperties = {
  fontSize: 10, color: 'var(--ps-text-muted)',
  marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px',
};

const presetBtnStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3,
  padding: '4px 6px', borderRadius: 3,
  background: 'transparent',
  border: '1px solid var(--ps-border-soft)',
  color: 'var(--ps-text-primary)',
  fontSize: 10, cursor: 'pointer',
};

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '4px 6px', fontSize: 11,
  background: 'var(--ps-bg-panel-header)',
  border: '1px solid var(--ps-border-soft)', borderRadius: 3,
  color: 'var(--ps-text-primary)',
};

const applyBtnStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3,
  width: '100%', padding: '4px 6px', borderRadius: 3,
  background: 'var(--ps-accent)', color: '#fff',
  border: 'none', fontSize: 11, fontWeight: 600,
  cursor: 'pointer',
};

function Loader2Hint() {
  return <Sparkles size={11} className="anim-spin" />;
}
