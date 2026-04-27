'use client';

import { useEffect, useRef, useState } from 'react';
import { useWorkflowStore } from '@/lib/workflow-store';
import {
  Crosshair, Download, Trash2, Edit3, GitBranch, Star,
  Tag as TagIcon, Check, X,
} from 'lucide-react';

export interface MenuAnchor {
  nodeId: string;
  clientX: number;
  clientY: number;
}

interface Props {
  anchor: MenuAnchor | null;
  onClose: () => void;
  onEnterEdit: (nodeId: string) => void;
  onCompareToggle: (nodeId: string) => void;
}

const TAG_PRESETS: Array<{ label: string; color: string }> = [
  { label: '主推', color: '#2680EB' },
  { label: '海报', color: '#E86C3A' },
  { label: '头像', color: '#33AB84' },
  { label: '待定', color: '#F5A623' },
  { label: '弃用', color: '#8E8E93' },
];

export default function PSNodeContextMenu({ anchor, onClose, onEnterEdit, onCompareToggle }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [newLabel, setNewLabel] = useState('');

  const setNodeLabel = useWorkflowStore(s => s.setNodeLabel);
  const setNodeTag = useWorkflowStore(s => s.setNodeTag);
  const setSelectedNode = useWorkflowStore(s => s.setSelectedNode);
  const removeNode = useWorkflowStore(s => s.removeNode);

  useEffect(() => {
    if (!anchor) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [anchor, onClose]);

  useEffect(() => {
    // reset per-open state
    setRenaming(false);
    setTagging(false);
    if (anchor) {
      const n = useWorkflowStore.getState().nodes.find(n => n.id === anchor.nodeId);
      setNewLabel(n?.data.label || '');
    }
  }, [anchor]);

  if (!anchor) return null;

  const node = useWorkflowStore.getState().nodes.find(n => n.id === anchor.nodeId);
  if (!node) return null;

  // 防止菜单超出视口
  const menuWidth = 220;
  const menuHeight = 320;
  const left = Math.min(anchor.clientX, window.innerWidth - menuWidth - 8);
  const top = Math.min(anchor.clientY, window.innerHeight - menuHeight - 8);

  const close = (runAfter?: () => void) => {
    onClose();
    runAfter?.();
  };

  return (
    <div
      ref={ref}
      style={{
        position: 'fixed', left, top, zIndex: 500,
        minWidth: menuWidth,
        background: 'var(--ps-bg-panel-header)',
        border: '1px solid var(--ps-border)',
        boxShadow: '0 8px 28px rgba(0,0,0,0.6)',
        borderRadius: 3,
        padding: '4px 0',
        color: 'var(--ps-text-primary)',
        fontSize: 11,
        userSelect: 'none',
      }}
    >
      {!renaming && !tagging && (
        <>
          <Row icon={<Crosshair size={12} />} label="设为当前节点" shortcut="" onClick={() => close(() => setSelectedNode(node.id))} />
          <Row icon={<Edit3 size={12} />} label="进入单图编辑" shortcut="Enter" onClick={() => close(() => onEnterEdit(node.id))} />
          <Row icon={<GitBranch size={12} />} label="加入/取消对比" onClick={() => close(() => onCompareToggle(node.id))} />
          <Divider />
          <Row icon={<Edit3 size={12} />} label="重命名标签" onClick={() => setRenaming(true)} noCloseOnClick />
          <Row icon={<TagIcon size={12} />} label="设置分支 Tag" onClick={() => setTagging(true)} noCloseOnClick />
          <Row icon={<Star size={12} />} label={node.data.tag === '★ 收藏' ? '取消收藏' : '收藏'} onClick={() => close(() =>
            setNodeTag(node.id, node.data.tag === '★ 收藏' ? undefined : '★ 收藏', '#F5A623')
          )} />
          <Divider />
          <Row icon={<Download size={12} />} label="下载图像" onClick={() => close(() => {
            if (!node.data.imageData) return;
            const a = document.createElement('a');
            a.href = node.data.imageData;
            a.download = `${node.data.label}.png`;
            a.click();
          })} disabled={!node.data.imageData} />
          <Row icon={<Trash2 size={12} />} label="删除节点（含子树）" danger onClick={() => close(() => {
            if (confirm(`删除节点「${node.data.label}」及其所有子节点？`)) removeNode(node.id);
          })} />
        </>
      )}

      {renaming && (
        <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>新标签</div>
          <input
            className="ps-input"
            autoFocus
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { setNodeLabel(node.id, newLabel.trim() || node.data.label); onClose(); }
              else if (e.key === 'Escape') setRenaming(false);
            }}
            style={{ width: '100%' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <button className="ps-btn" onClick={() => setRenaming(false)}><X size={10} /></button>
            <button className="ps-btn" data-variant="primary" onClick={() => {
              setNodeLabel(node.id, newLabel.trim() || node.data.label);
              onClose();
            }}><Check size={10} /></button>
          </div>
        </div>
      )}

      {tagging && (
        <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>选择分支 Tag</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {TAG_PRESETS.map(t => (
              <button
                key={t.label}
                onClick={() => { setNodeTag(node.id, t.label, t.color); onClose(); }}
                style={{
                  padding: '3px 9px', borderRadius: 3,
                  background: t.color, color: '#fff',
                  border: 'none', cursor: 'pointer',
                  fontSize: 10, fontWeight: 700,
                }}
              >{t.label}</button>
            ))}
          </div>
          <button
            className="ps-btn"
            onClick={() => { setNodeTag(node.id, undefined); onClose(); }}
          >
            清除 Tag
          </button>
          <button className="ps-btn" onClick={() => setTagging(false)}>取消</button>
        </div>
      )}
    </div>
  );
}

function Row({ icon, label, shortcut, onClick, disabled, danger }: {
  icon: React.ReactNode; label: string; shortcut?: string;
  onClick: () => void; disabled?: boolean; danger?: boolean;
  /** 兼容旧 prop（不再使用） */
  noCloseOnClick?: boolean;
}) {
  return (
    <button
      disabled={disabled}
      onClick={(e) => { e.stopPropagation(); if (!disabled) onClick(); }}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '5px 12px', gap: 8,
        background: 'transparent', border: 'none',
        color: disabled ? 'var(--ps-text-disabled)' : danger ? 'var(--ps-danger)' : 'var(--ps-text-primary)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 11, textAlign: 'left',
      }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.background = 'var(--ps-accent)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      {icon}
      <span style={{ flex: 1 }}>{label}</span>
      {shortcut && <span style={{ color: 'var(--ps-text-muted)', fontSize: 10 }}>{shortcut}</span>}
    </button>
  );
}

function Divider() {
  return <div style={{ height: 1, margin: '4px 0', background: 'var(--ps-border-divider)' }} />;
}
