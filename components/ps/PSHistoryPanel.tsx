'use client';

import { useWorkflowStore } from '@/lib/workflow-store';
import { useAppStore } from '@/lib/store';
import { Clock, Trash2 } from 'lucide-react';
import { useCallback } from 'react';

/**
 * Photoshop-style history panel — linear list of canvas snapshots
 * (our workflow nodes doubled as history).
 */
export default function PSHistoryPanel() {
  const nodes = useWorkflowStore(s => s.nodes);
  const edges = useWorkflowStore(s => s.edges);
  const clearWorkflow = useWorkflowStore(s => s.clearWorkflow);
  const setCanvasImage = useAppStore(s => s.setCanvasImage);
  const setCanvasMode = useAppStore(s => s.setCanvasMode);

  const sorted = [...nodes].sort((a, b) => a.data.timestamp - b.data.timestamp);

  const restore = useCallback((img: string) => {
    setCanvasImage(img);
    setCanvasMode('smart');
  }, [setCanvasImage, setCanvasMode]);

  if (sorted.length === 0) {
    return (
      <div style={{
        padding: 20, color: 'var(--ps-text-muted)',
        textAlign: 'center', fontSize: 11,
      }}>
        尚无历史。每次生成/编辑将自动产生一条历史记录。
      </div>
    );
  }

  return (
    <div>
      <div style={{
        display: 'flex', alignItems: 'center',
        padding: '6px 10px',
        borderBottom: '1px solid var(--ps-border-divider)',
        color: 'var(--ps-text-secondary)', fontSize: 11,
      }}>
        <Clock size={11} />
        <span style={{ marginLeft: 6 }}>共 {sorted.length} 条</span>
        <button
          className="ps-btn"
          style={{ marginLeft: 'auto', padding: '2px 8px' }}
          onClick={() => {
            if (confirm('清空所有历史？')) clearWorkflow();
          }}
          title="清空"
        >
          <Trash2 size={10} />
        </button>
      </div>
      <div>
        {sorted.map((node, i) => {
          const isLast = i === sorted.length - 1;
          const inEdge = edges.find(e => e.target === node.id);
          const op = inEdge?.data?.operation || (i === 0 ? '首次生成' : '修改');
          const time = new Date(node.data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return (
            <button
              key={node.id}
              onClick={() => restore(node.data.imageData)}
              style={{
                width: '100%',
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '6px 10px',
                background: isLast ? 'var(--ps-bg-panel-alt)' : 'transparent',
                border: 'none',
                borderLeft: isLast ? '2px solid var(--ps-accent)' : '2px solid transparent',
                color: 'var(--ps-text-primary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
              onMouseEnter={(e) => { if (!isLast) e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; }}
              onMouseLeave={(e) => { if (!isLast) e.currentTarget.style.background = 'transparent'; }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={node.data.imageData}
                alt={node.data.label}
                style={{
                  width: 32, height: 32, objectFit: 'cover',
                  borderRadius: 2, border: '1px solid var(--ps-border-soft)',
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {i + 1}. {op}
                </div>
                <div style={{ fontSize: 9, color: 'var(--ps-text-muted)', marginTop: 2 }}>
                  {time}{isLast ? ' · 当前' : ''}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
