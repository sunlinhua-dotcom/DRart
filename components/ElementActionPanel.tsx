'use client';

import { useState, useRef, useCallback } from 'react';
import { X, Paintbrush, RefreshCw, Upload, Loader2, Check, AlertCircle } from 'lucide-react';
import { useAppStore, type DetectedElement } from '@/lib/store';
import { inpaintImageAction } from '@/app/actions/inpaint';
import { recordUsage } from '@/app/actions/db-actions';

interface Props {
  projectId?: number;
  element: DetectedElement;
  onClose: () => void;
}

type TabType = 'repaint' | 'replace';

export default function ElementActionPanel({ projectId, element, onClose }: Props) {
  const [tab, setTab] = useState<TabType>('repaint');
  const [repaintPrompt, setRepaintPrompt] = useState('');
  const [replacementImage, setReplacementImage] = useState<string | null>(null);
  const [replacePrompt, setReplacePrompt] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    canvasImage,
    inpaintStatus,
    setInpaintStatus,
    setCanvasImage,
    pushInpaintHistory,
    setSelectedElement,
  } = useAppStore();

  const handleUploadReplacement = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setReplacementImage(ev.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleExecute = useCallback(async () => {
    if (!canvasImage) return;
    if (tab === 'repaint' && !repaintPrompt.trim()) return;
    if (tab === 'replace' && !replacementImage) return;

    setInpaintStatus('generating');

    try {
      const result = await inpaintImageAction({
        originalImage: canvasImage,
        prompt: tab === 'repaint' ? repaintPrompt : replacePrompt,
        elementLabel: element.label,
        replacementImage: tab === 'replace' ? replacementImage! : undefined,
        mode: tab,
      });

      if (result.success && result.imageData) {
        pushInpaintHistory(canvasImage);
        setCanvasImage(result.imageData);
        // 记录用量
        if (projectId) await recordUsage(projectId, 'inpaint', '1:1');
        setInpaintStatus('done');
        setTimeout(() => {
          onClose();
          setSelectedElement(null);
          setInpaintStatus('idle');
        }, 1200);
      } else {
        setInpaintStatus('error');
        setTimeout(() => setInpaintStatus('idle'), 3000);
      }
    } catch {
      setInpaintStatus('error');
      setTimeout(() => setInpaintStatus('idle'), 3000);
    }
  }, [
    canvasImage, tab, repaintPrompt, replacementImage, replacePrompt,
    element, projectId, setInpaintStatus, setCanvasImage, pushInpaintHistory, onClose, setSelectedElement,
  ]);

  const isProcessing = inpaintStatus === 'generating';
  const isDone = inpaintStatus === 'done';
  const isError = inpaintStatus === 'error';

  const rgb = element.color.match(/rgba?\((\d+),(\d+),(\d+)/);
  const accentColor = rgb ? `rgb(${rgb[1]},${rgb[2]},${rgb[3]})` : '#06b6d4';

  const canSubmit = tab === 'repaint' ? !!repaintPrompt.trim() : !!replacementImage;

  // 计算吸附位置：基于 element.bbox 把面板吸附到该元素旁边
  // bbox 是相对值 0-1；取右上角作为锚点，面板放在元素右侧（如果不够则放左侧）
  const PANEL_W = 300;
  const left = element.bbox.x + element.bbox.width;
  const placeRight = left + PANEL_W / 100 < 1; // 距离右边缘还有空间
  const stickyStyle: React.CSSProperties = placeRight ? {
    left: `${(element.bbox.x + element.bbox.width) * 100}%`,
    top: `${element.bbox.y * 100}%`,
    marginLeft: 8,
  } : {
    right: `${(1 - element.bbox.x) * 100}%`,
    top: `${element.bbox.y * 100}%`,
    marginRight: 8,
  };

  return (
    <div style={{
      position: 'absolute',
      width: PANEL_W,
      maxHeight: 'calc(100% - 32px)',
      borderRadius: 6,
      background: 'var(--ps-bg-panel)', border: '1px solid var(--ps-border)',
      boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
      overflow: 'auto', zIndex: 50,
      ...stickyStyle,
    }}>
      {/* 标题 */}
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid var(--ps-border-soft)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: accentColor, flexShrink: 0 }} />
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ps-text-primary)' }}>{element.label}</span>
          <span style={{
            fontSize: 10, padding: '1px 8px', borderRadius: 999,
            background: 'var(--ps-bg-panel-alt)', color: 'var(--ps-text-secondary)', fontWeight: 600,
          }}>
            {Math.round(element.confidence * 100)}%
          </span>
        </div>
        <button onClick={onClose} style={{
          width: 26, height: 26, borderRadius: 6,
          border: 'none', background: 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', color: 'var(--ps-text-muted)',
        }}>
          <X size={14} />
        </button>
      </div>

      {/* Tab */}
      <div style={{
        display: 'flex', gap: 4,
        margin: '12px 16px', padding: 3, borderRadius: 10,
        background: 'var(--ps-bg-panel-alt)', border: '1px solid var(--ps-border-soft)',
      }}>
        {([
          { key: 'repaint' as const, icon: <Paintbrush size={12} />, label: '重绘' },
          { key: 'replace' as const, icon: <RefreshCw size={12} />, label: '替换' },
        ]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              flex: 1, padding: '5px 0', borderRadius: 8,
              border: tab === t.key ? '1px solid var(--ps-border-soft)' : '1px solid transparent',
              background: tab === t.key ? 'var(--ps-bg-panel)' : 'transparent',
              color: tab === t.key ? 'var(--ps-accent)' : 'var(--ps-text-secondary)',
              fontSize: 12, fontWeight: tab === t.key ? 700 : 500,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
            }}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: '0 16px 16px' }}>
        {tab === 'repaint' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)' }}>
              描述你希望 <strong style={{ color: 'var(--ps-text-primary)' }}>{element.label}</strong> 变成什么样
            </p>
            <textarea
              value={repaintPrompt}
              onChange={(e) => setRepaintPrompt(e.target.value)}
              placeholder={`例如：把${element.label}换成赛博朋克风格...`}
              rows={3}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 10,
                border: '1px solid var(--ps-border-soft)', background: 'var(--ps-bg-panel-alt)',
                fontSize: 13, color: 'var(--ps-text-primary)', resize: 'none',
                outline: 'none', fontFamily: 'inherit', lineHeight: 1.5,
              }}
            />
          </div>
        )}

        {tab === 'replace' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)' }}>
              上传新元素图替换 <strong style={{ color: 'var(--ps-text-primary)' }}>{element.label}</strong>
            </p>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                borderRadius: 10, minHeight: 100,
                border: replacementImage ? 'none' : '2px dashed var(--ps-border-soft)',
                background: replacementImage ? 'transparent' : 'var(--ps-bg-panel-alt)',
                cursor: 'pointer', overflow: 'hidden',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              {replacementImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={replacementImage} alt="" style={{ width: '100%', height: 100, objectFit: 'cover' }} />
              ) : (
                <div style={{ textAlign: 'center', padding: 16 }}>
                  <Upload size={18} color="var(--ps-text-muted)" style={{ marginBottom: 6 }} />
                  <p style={{ fontSize: 11, color: 'var(--ps-text-muted)', fontWeight: 500 }}>点击上传</p>
                </div>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUploadReplacement} style={{ display: 'none' }} />
            <textarea
              value={replacePrompt}
              onChange={(e) => setReplacePrompt(e.target.value)}
              placeholder="描述融合方式（可选）..."
              rows={2}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 10,
                border: '1px solid var(--ps-border-soft)', background: 'var(--ps-bg-panel-alt)',
                fontSize: 12, color: 'var(--ps-text-primary)', resize: 'none',
                outline: 'none', fontFamily: 'inherit', lineHeight: 1.5,
              }}
            />
          </div>
        )}

        {/* 执行按钮 */}
        <button
          onClick={handleExecute}
          disabled={isProcessing || isDone || !canSubmit}
          style={{
            width: '100%', marginTop: 12,
            padding: '10px 0', borderRadius: 999,
            border: 'none',
            background: isDone ? 'var(--ps-success)' : isError ? 'var(--ps-danger)' : canSubmit && !isProcessing ? 'var(--ps-accent)' : 'var(--ps-bg-panel-header)',
            color: isDone || isError || (canSubmit && !isProcessing) ? '#fff' : '#a1a1aa',
            fontSize: 13, fontWeight: 700,
            cursor: isProcessing || isDone || !canSubmit ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}
        >
          {isProcessing ? (<><Loader2 size={14} className="anim-spin" /> AI 重绘中...</>)
            : isDone ? (<><Check size={14} /> 完成！</>)
            : isError ? (<><AlertCircle size={14} /> 重绘失败</>)
            : tab === 'repaint' ? (<><Paintbrush size={14} /> 开始重绘</>)
            : (<><RefreshCw size={14} /> 融合替换</>)}
        </button>

        {isProcessing && (
          <p style={{ fontSize: 11, color: 'var(--ps-text-muted)', textAlign: 'center', marginTop: 8 }}>
            通常需要 15-30 秒
          </p>
        )}
      </div>
    </div>
  );
}