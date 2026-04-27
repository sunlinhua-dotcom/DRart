'use client';

import { useAppStore } from '@/lib/store';
import { useWorkflowStore } from '@/lib/workflow-store';
import { useMarkActions } from '../MarkActionsContext';
import { Crosshair, Eraser, Expand, Wand2, Undo2, Redo2, Trash2, Send, ZoomIn } from 'lucide-react';

/**
 * Photoshop-style Options Bar (context-sensitive).
 * Shows different controls depending on activeTool.
 */
export default function PSOptionsBar() {
  const {
    activeTool,
    markPins, clearMarkPins,
    inpaintHistory, popInpaintHistory,
    selectedAspectRatio, setSelectedAspectRatio,
  } = useAppStore();
  // P1-17: markActions 改从 Context 取
  const markActions = useMarkActions();

  return (
    <div
      style={{
        height: 'var(--ps-row-options)',
        flexShrink: 0,
        background: 'var(--ps-bg-panel-header)',
        borderBottom: '1px solid var(--ps-border)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 10px',
        color: 'var(--ps-text-primary)',
        fontSize: 'var(--ps-font-size-md)',
      }}
    >
      {/* Always-on: tool label on the left */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ps-text-secondary)', fontSize: 11 }}>
        <ToolIcon tool={activeTool} />
        <span style={{ color: 'var(--ps-text-primary)', fontWeight: 600 }}>{toolLabel(activeTool)}</span>
      </div>

      <Separator />

      {activeTool === 'mark' && (() => {
        const hasInstr = markPins.some(p => p.instruction.trim() || p.referenceImage);
        const canSubmit = markPins.length > 0 && hasInstr;
        return (
          <>
            <span style={{ color: 'var(--ps-text-secondary)' }}>
              已标记 <strong style={{ color: 'var(--ps-text-primary)' }}>{markPins.length}</strong> / 10
            </span>
            <button
              className="ps-btn"
              disabled={markPins.length === 0}
              onClick={() => clearMarkPins()}
            >
              <Trash2 size={11} />
              清空
            </button>
            <button
              disabled={!canSubmit}
              onClick={() => markActions.submit?.()}
              style={canSubmit ? {
                // 高亮:绿色实底 + 阴影,主操作 CTA
                padding: '0 14px', height: 26, borderRadius: 4,
                border: '1px solid #10b981',
                background: '#10b981',
                color: '#fff',
                fontSize: 12, fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(16,185,129,0.4)',
                display: 'inline-flex', alignItems: 'center', gap: 5,
                animation: 'pulse-ready 1.6s ease-in-out infinite',
              } : {
                // 灰色 disabled
                padding: '0 14px', height: 26, borderRadius: 4,
                border: '1px solid var(--ps-border-soft)',
                background: 'transparent',
                color: 'var(--ps-text-muted)',
                fontSize: 12, fontWeight: 600,
                cursor: 'not-allowed',
                display: 'inline-flex', alignItems: 'center', gap: 5,
              }}
              title={canSubmit ? '提交所有标记给 AI 一次性重绘' : '请先标记 + 填写指令(或上传参考图)'}
            >
              <Send size={12} />
              {canSubmit ? `🚀 提交重绘 ${markPins.length} 处` : '提交编辑'}
            </button>
            <style>{`
              @keyframes pulse-ready {
                0%, 100% { box-shadow: 0 2px 6px rgba(16,185,129,0.4); }
                50% { box-shadow: 0 2px 14px rgba(16,185,129,0.7); }
              }
            `}</style>
          </>
        );
      })()}

      {activeTool === 'crop' && (
        <>
          <span style={{ color: 'var(--ps-text-secondary)' }}>方向：</span>
          {['left', 'right', 'top', 'bottom', 'all'].map(dir => (
            <button
              key={dir}
              className="ps-btn"
              onClick={() => markActions.outpaint?.(dir, selectedAspectRatio)}
            >
              {({ left: '左', right: '右', top: '上', bottom: '下', all: '全部' } as Record<string, string>)[dir]}
            </button>
          ))}
          <Separator />
          <span style={{ color: 'var(--ps-text-secondary)' }}>比例：</span>
          <select
            className="ps-input"
            value={selectedAspectRatio}
            onChange={(e) => setSelectedAspectRatio(e.target.value)}
          >
            {['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9', '9:21'].map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </>
      )}

      {activeTool === 'eraser' && (
        <>
          <input
            className="ps-input"
            placeholder="描述要擦除的对象（例：背景里的人影）"
            style={{ width: 340 }}
            id="ps-erase-input"
          />
          <button
            className="ps-btn"
            data-variant="primary"
            onClick={() => {
              const el = document.getElementById('ps-erase-input') as HTMLInputElement | null;
              const v = el?.value.trim();
              if (!v) return;
              markActions.eraseObject?.(v);
              if (el) el.value = '';
            }}
          >
            <Eraser size={11} />
            擦除
          </button>
        </>
      )}

      {activeTool === 'magic' && (
        <>
          <span style={{ color: 'var(--ps-text-secondary)' }}>
            点击画布元素识别。魔术棒会调用 LITE 模型定位。
          </span>
          <Separator />
          <button
            className="ps-btn"
            onClick={() => markActions.removeBackground?.()}
          >
            <Wand2 size={11} />
            魔棒抠主体
          </button>
        </>
      )}

      {activeTool === 'text' && (
        <span style={{ color: 'var(--ps-text-secondary)' }}>
          双击画布上的文字层进入编辑 · OCR 分离可在「图像」菜单中执行
        </span>
      )}

      {(activeTool === 'zoom' || activeTool === 'hand') && (
        <span style={{ color: 'var(--ps-text-secondary)' }}>
          空格键在任何工具下都可临时抓手 · Ctrl/⌘+滚轮指向缩放
        </span>
      )}

      {activeTool === 'move' && (
        <span style={{ color: 'var(--ps-text-secondary)' }}>
          在画布上拖拽标记点、素材图层、文字层
        </span>
      )}

      {/* Right side — Graph undo/redo + fallback inpaint undo */}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
        <GraphUndoBtns />
        <Separator />
        <button
          className="ps-btn"
          disabled={inpaintHistory.length === 0}
          onClick={() => popInpaintHistory()}
          title="撤销单图编辑"
        >
          <Undo2 size={12} />
        </button>
      </div>
    </div>
  );
}

function Separator() {
  return <div style={{ width: 1, height: 18, background: 'var(--ps-border-divider)' }} />;
}

function GraphUndoBtns() {
  const undoLen = useWorkflowStore(s => s.undoStack.length);
  const redoLen = useWorkflowStore(s => s.redoStack.length);
  return (
    <>
      <button
        className="ps-btn"
        disabled={undoLen === 0}
        onClick={() => useWorkflowStore.getState().undo()}
        title="撤销画布节点（⌘Z）"
      >
        <Undo2 size={12} />
      </button>
      <button
        className="ps-btn"
        disabled={redoLen === 0}
        onClick={() => useWorkflowStore.getState().redo()}
        title="重做（⌘⇧Z）"
      >
        <Redo2 size={12} />
      </button>
    </>
  );
}

function ToolIcon({ tool }: { tool: string }) {
  const size = 13;
  switch (tool) {
    case 'mark': return <Crosshair size={size} />;
    case 'crop': return <Expand size={size} />;
    case 'eraser': return <Eraser size={size} />;
    case 'magic': return <Wand2 size={size} />;
    case 'zoom': return <ZoomIn size={size} />;
    default: return <span style={{ width: size }} />;
  }
}

function toolLabel(t: string) {
  return ({
    move: '移动工具', mark: 'Mark 标记',  magic: '魔术棒',
    crop: '画布扩展', eraser: '智能擦除', text: '文字',
    hand: '抓手',    zoom: '缩放',
  } as Record<string, string>)[t] || t;
}
