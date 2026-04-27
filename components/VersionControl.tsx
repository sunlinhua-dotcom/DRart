'use client';

// 版本快照面板 — 接 SQLite 真实持久化
// 数据流:VersionControl → server actions(createSnapshot/getProjectSnapshots/deleteSnapshot) → drizzle → snapshots 表

import { useState, useCallback, useEffect } from 'react';
import { Camera, Clock, Image as ImageIcon, Trash2, RotateCcw } from 'lucide-react';
import {
  createSnapshot as svrCreateSnapshot,
  getProjectSnapshots as svrGetProjectSnapshots,
  deleteSnapshot as svrDeleteSnapshot,
} from '@/app/actions/db-actions';

interface Snapshot {
  id: number;
  projectId: number;
  label: string;
  thumbnail: string;
  canvasData: string;
  createdAt: string;
}

interface Props {
  projectId: number;
  currentImage?: string | null;
  onRestore?: (imageData: string) => void;
}

export default function VersionControl({ projectId, currentImage, onRestore }: Props) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [labelInput, setLabelInput] = useState('');

  const loadSnapshots = useCallback(async () => {
    try {
      const data = await svrGetProjectSnapshots(projectId);
      setSnapshots(data as Snapshot[]);
    } catch {
      setSnapshots([]);
    }
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await svrGetProjectSnapshots(projectId);
        if (!cancelled) setSnapshots(data as Snapshot[]);
      } catch {
        if (!cancelled) setSnapshots([]);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  const handleSave = useCallback(async () => {
    if (!currentImage) return;
    setSaving(true);
    const label = labelInput.trim() || `快照 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
    try {
      await svrCreateSnapshot(projectId, label, currentImage, currentImage);
      setLabelInput('');
      await loadSnapshots();
    } catch (err) {
      console.error('[VersionControl] saveSnapshot error:', err);
    } finally {
      setSaving(false);
    }
  }, [currentImage, labelInput, projectId, loadSnapshots]);

  const handleDelete = useCallback(async (id: number) => {
    try {
      await svrDeleteSnapshot(id);
      await loadSnapshots();
    } catch (err) {
      console.error('[VersionControl] delete error:', err);
    }
  }, [loadSnapshots]);

  const handleRestore = useCallback((snap: Snapshot) => {
    if (onRestore && snap.canvasData) onRestore(snap.canvasData);
  }, [onRestore]);

  return (
    <div style={{ padding: 0, color: 'var(--ps-text-primary)' }}>
      <button
        onClick={() => setCollapsed(c => !c)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          width: '100%', padding: '6px 8px',
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--ps-text-secondary)', fontSize: 11, fontWeight: 600,
          textTransform: 'uppercase', letterSpacing: '0.5px',
        }}
      >
        <Clock size={12} />
        版本快照 ({snapshots.length})
      </button>

      {!collapsed && (
        <div style={{ padding: '0 8px 8px' }}>
          <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
            <input
              value={labelInput}
              onChange={e => setLabelInput(e.target.value)}
              placeholder="快照备注(可选)"
              style={{
                flex: 1, padding: '4px 6px', fontSize: 11,
                background: 'var(--ps-bg-panel-alt)',
                border: '1px solid var(--ps-border-soft)', borderRadius: 3,
                color: 'var(--ps-text-primary)',
              }}
            />
            <button
              onClick={handleSave}
              disabled={!currentImage || saving}
              style={{
                padding: '4px 8px', fontSize: 11,
                background: 'var(--ps-accent)', color: '#fff',
                border: 'none', borderRadius: 3,
                cursor: currentImage && !saving ? 'pointer' : 'not-allowed',
                opacity: currentImage && !saving ? 1 : 0.5,
                display: 'flex', alignItems: 'center', gap: 4,
              }}
            >
              <Camera size={11} />
              {saving ? '保存中…' : '快照'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {snapshots.length === 0 && (
              <div style={{ padding: '16px 8px', textAlign: 'center', fontSize: 11, color: 'var(--ps-text-muted)' }}>
                暂无快照
              </div>
            )}
            {snapshots.map(snap => (
              <div
                key={snap.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 6px', borderRadius: 3,
                  background: 'var(--ps-bg-panel-alt)',
                }}
              >
                <div style={{
                  width: 32, height: 32, borderRadius: '4px', overflow: 'hidden',
                  background: 'var(--color-bg-elevated, #f9fafb)',
                  flexShrink: 0,
                }}>
                  {snap.thumbnail ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={snap.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <ImageIcon size={16} style={{ margin: '8px auto', display: 'block', opacity: 0.3 }} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 11, fontWeight: 500,
                    color: 'var(--ps-text-primary)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {snap.label}
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--ps-text-muted)' }}>
                    {new Date(snap.createdAt).toLocaleString('zh-CN')}
                  </div>
                </div>
                {onRestore && (
                  <button
                    onClick={() => handleRestore(snap)}
                    title="恢复到此快照"
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--ps-text-secondary)', padding: 2,
                    }}
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
                <button
                  onClick={() => handleDelete(snap.id)}
                  title="删除快照"
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--ps-text-muted)', padding: 2,
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
