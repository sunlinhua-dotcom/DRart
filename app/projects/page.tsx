'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  PSPage, PSHeading, PSCard, PSEmptyState, PSBadge,
} from '@/components/ps/primitives';
import {
  getAllProjects, searchProjects, deleteProjects,
  updateProjectTitle, createProject,
} from '@/app/actions/db-actions';
import { useConfirm } from '@/components/ConfirmProvider';
import type { Project } from '@/lib/db-types';
import {
  Search, Trash2, Edit3, Check, X, FolderOpen, Plus,
  Image as ImageIcon,
  Calendar, Clock, Type as TypeIcon, LayoutGrid, List,
} from 'lucide-react';

type SortMode = 'updated' | 'created' | 'title';
type ViewMode = 'grid' | 'list';

export default function ProjectsPage() {
  const router = useRouter();
  const { status } = useSession();
  const confirm = useConfirm();

  const [projects, setProjects] = useState<Project[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [loading, setLoading] = useState(true);

  const loadProjects = useCallback(async () => {
    if (status !== 'authenticated') { setLoading(false); return; }
    setLoading(true);
    const results = searchQuery ? await searchProjects(searchQuery) : await getAllProjects();
    setProjects(results);
    setLoading(false);
  }, [searchQuery, status]);

  // effect 用本地异步函数 + cancelled flag，避免 lint 的 set-state-in-effect 报警
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (status !== 'authenticated') {
        if (!cancelled) setLoading(false);
        return;
      }
      if (!cancelled) setLoading(true);
      const results = searchQuery ? await searchProjects(searchQuery) : await getAllProjects();
      if (!cancelled) {
        setProjects(results);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [searchQuery, status]);

  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      if (sortMode === 'updated') return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      if (sortMode === 'created') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return a.title.localeCompare(b.title, 'zh');
    });
  }, [projects, sortMode]);

  const toggleSelectAll = () => {
    if (selectedIds.size === projects.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(projects.map(p => p.id!)));
  };

  const toggleSelect = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedIds(next);
  };

  const handleCreate = async () => {
    const id = await createProject('未命名项目');
    router.push(`/project/${id}`);
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    const ok = await confirm({
      title: '删除项目',
      message: `确定删除 ${selectedIds.size} 个项目？所有画布历史和设置将不可恢复。`,
      confirmText: '删除', danger: true,
    });
    if (!ok) return;
    await deleteProjects(Array.from(selectedIds));
    setSelectedIds(new Set());
    loadProjects();
  };

  const startEdit = (p: Project) => { setEditingId(p.id!); setEditTitle(p.title); };
  const saveEdit = async () => {
    if (editingId && editTitle.trim()) {
      await updateProjectTitle(editingId, editTitle.trim());
      setEditingId(null);
      loadProjects();
    }
  };

  const formatDate = (d: Date) => {
    const date = new Date(d);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffH = diffMs / (1000 * 60 * 60);
    if (diffH < 24) return `${Math.floor(diffH)} 小时前`;
    if (diffH < 24 * 7) return `${Math.floor(diffH / 24)} 天前`;
    return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <PSPage active="projects">
      <PSHeading
        icon={<FolderOpen size={22} />}
        title="所有项目"
        subtitle={status === 'authenticated'
          ? `共 ${projects.length} 个项目 · 管理和浏览你的所有创意画布`
          : '请先登录查看项目'}
        action={
          <button
            onClick={handleCreate}
            className="ps-btn"
            data-variant="primary"
            style={{ height: 32, padding: '0 16px', fontSize: 12 }}
          >
            <Plus size={12} />
            新建项目
          </button>
        }
      />

      {/* 工具栏：搜索 + 排序 + 视图切换 + 批量操作 */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        marginBottom: 16, flexWrap: 'wrap',
      }}>
        {/* 搜索 */}
        <div style={{
          flex: '1 1 320px', minWidth: 240,
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '0 12px', height: 32,
          borderRadius: 4,
          background: 'var(--ps-bg-panel-alt)',
          border: '1px solid var(--ps-border-soft)',
        }}>
          <Search size={13} color="var(--ps-text-muted)" />
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="搜索项目名称…"
            style={{
              flex: 1, border: 'none', background: 'transparent',
              color: 'var(--ps-text-primary)', outline: 'none',
              fontSize: 12, padding: 0,
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{
                border: 'none', background: 'transparent',
                cursor: 'pointer', color: 'var(--ps-text-muted)', padding: 0,
                display: 'flex', alignItems: 'center',
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* 排序切换 */}
        <div style={{
          display: 'flex', height: 32, borderRadius: 4,
          background: 'var(--ps-bg-panel-alt)',
          border: '1px solid var(--ps-border-soft)',
          overflow: 'hidden',
        }}>
          {([
            ['updated', '最近修改', <Clock size={11} key="i" />],
            ['created', '创建时间', <Calendar size={11} key="i" />],
            ['title', '名称', <TypeIcon size={11} key="i" />],
          ] as const).map(([key, label, icon]) => {
            const isActive = sortMode === key;
            return (
              <button
                key={key}
                onClick={() => setSortMode(key)}
                style={{
                  padding: '0 12px',
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  background: isActive ? 'var(--ps-accent)' : 'transparent',
                  color: isActive ? 'var(--ps-text-on-accent)' : 'var(--ps-text-secondary)',
                  border: 'none', borderRight: '1px solid var(--ps-border-soft)',
                  fontSize: 11, fontWeight: isActive ? 600 : 500,
                  cursor: 'pointer',
                }}
              >
                {icon}
                {label}
              </button>
            );
          })}
        </div>

        {/* 视图切换 */}
        <div style={{
          display: 'flex', height: 32, borderRadius: 4,
          background: 'var(--ps-bg-panel-alt)',
          border: '1px solid var(--ps-border-soft)',
          overflow: 'hidden',
        }}>
          {([
            ['grid', <LayoutGrid size={12} key="i" />, '网格视图'],
            ['list', <List size={12} key="i" />, '列表视图'],
          ] as const).map(([mode, icon, title]) => {
            const isActive = viewMode === mode;
            return (
              <button
                key={mode}
                title={title}
                onClick={() => setViewMode(mode)}
                style={{
                  width: 32,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  background: isActive ? 'var(--ps-accent)' : 'transparent',
                  color: isActive ? 'var(--ps-text-on-accent)' : 'var(--ps-text-secondary)',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                {icon}
              </button>
            );
          })}
        </div>

        {/* 批量操作 */}
        {selectedIds.size > 0 && (
          <button
            onClick={handleBatchDelete}
            className="ps-btn"
            style={{
              background: 'rgba(227,72,80,0.1)',
              color: 'var(--ps-danger)',
              borderColor: 'rgba(227,72,80,0.3)',
            }}
          >
            <Trash2 size={11} />
            删除 {selectedIds.size}
          </button>
        )}
      </div>

      {/* 全选栏 — 仅当有项目时 */}
      {sortedProjects.length > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 4px', marginBottom: 12,
          borderBottom: '1px solid var(--ps-border-soft)',
        }}>
          <button
            onClick={toggleSelectAll}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: 0, border: 'none', background: 'transparent',
              cursor: 'pointer', color: 'var(--ps-text-secondary)',
              fontSize: 11,
            }}
          >
            <span style={{
              width: 14, height: 14, borderRadius: 2,
              border: `1.5px solid ${selectedIds.size === projects.length && projects.length > 0 ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
              background: selectedIds.size === projects.length && projects.length > 0 ? 'var(--ps-accent)' : 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {selectedIds.size === projects.length && projects.length > 0 && <Check size={10} color="#fff" />}
            </span>
            {selectedIds.size === 0 ? '全选' : `已选 ${selectedIds.size} / ${projects.length}`}
          </button>
        </div>
      )}

      {/* 内容 */}
      {status === 'loading' || loading ? (
        <PSEmptyState
          icon={<Clock size={28} />}
          title="加载中…"
          description="正在读取你的所有项目"
        />
      ) : status !== 'authenticated' ? (
        <PSEmptyState
          icon={<FolderOpen size={32} />}
          title="尚未登录"
          description="登录后才能查看和管理你的项目"
        />
      ) : sortedProjects.length === 0 ? (
        <PSEmptyState
          icon={<FolderOpen size={32} />}
          title={searchQuery ? '没有匹配的项目' : '还没有任何项目'}
          description={searchQuery ? '试试其他搜索词' : '点击右上角「新建项目」开始你的第一个创作'}
          action={!searchQuery && (
            <button onClick={handleCreate} className="ps-btn" data-variant="primary">
              <Plus size={11} />
              新建项目
            </button>
          )}
        />
      ) : viewMode === 'grid' ? (
        // ─── Grid 视图 ───
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 12,
        }}>
          {sortedProjects.map(p => {
            const isSelected = selectedIds.has(p.id!);
            const isEditing = editingId === p.id;
            return (
              <PSCard
                key={p.id}
                padding={0}
                style={{
                  position: 'relative',
                  border: isSelected ? '1px solid var(--ps-accent)' : '1px solid var(--ps-border-soft)',
                  overflow: 'hidden',
                }}
              >
                {/* 复选框 */}
                <button
                  onClick={(e) => { e.stopPropagation(); toggleSelect(p.id!); }}
                  style={{
                    position: 'absolute', top: 8, left: 8,
                    width: 20, height: 20, borderRadius: 3,
                    border: `1.5px solid ${isSelected ? 'var(--ps-accent)' : 'rgba(255,255,255,0.4)'}`,
                    background: isSelected ? 'var(--ps-accent)' : 'rgba(0,0,0,0.5)',
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    zIndex: 2,
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  {isSelected && <Check size={12} color="#fff" />}
                </button>

                {/* 缩略图 */}
                <div
                  onClick={() => !isEditing && router.push(`/project/${p.id}`)}
                  style={{
                    width: '100%', paddingTop: '62%', position: 'relative',
                    background: 'var(--ps-bg-panel-alt)',
                    cursor: 'pointer',
                    overflow: 'hidden',
                  }}
                >
                  {p.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.thumbnail} alt={p.title}
                      style={{
                        position: 'absolute', top: 0, left: 0,
                        width: '100%', height: '100%', objectFit: 'cover',
                      }}
                    />
                  ) : (
                    <div style={{
                      position: 'absolute', inset: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <ImageIcon size={32} color="var(--ps-text-disabled)" />
                    </div>
                  )}
                </div>

                {/* 信息条 */}
                <div style={{
                  padding: 10,
                  borderTop: '1px solid var(--ps-border-soft)',
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          autoFocus
                          className="ps-input"
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') saveEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          style={{ flex: 1, fontSize: 12, height: 24, padding: '0 6px' }}
                        />
                        <button
                          onClick={saveEdit}
                          style={{
                            width: 24, height: 24, borderRadius: 3,
                            border: 'none', background: 'var(--ps-accent)',
                            color: '#fff', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          <Check size={11} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div
                          onClick={() => router.push(`/project/${p.id}`)}
                          style={{
                            fontSize: 12, fontWeight: 600,
                            color: 'var(--ps-text-primary)',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            cursor: 'pointer',
                          }}
                        >
                          {p.title}
                        </div>
                        <div style={{
                          fontSize: 10, color: 'var(--ps-text-muted)',
                          marginTop: 2,
                        }}>
                          {formatDate(p.updatedAt)}
                        </div>
                      </>
                    )}
                  </div>
                  {!isEditing && (
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button
                        onClick={(e) => { e.stopPropagation(); startEdit(p); }}
                        title="重命名"
                        style={{
                          width: 22, height: 22, borderRadius: 3,
                          border: 'none', background: 'transparent',
                          color: 'var(--ps-text-muted)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'var(--ps-bg-panel-header)'; e.currentTarget.style.color = 'var(--ps-text-primary)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--ps-text-muted)'; }}
                      >
                        <Edit3 size={11} />
                      </button>
                    </div>
                  )}
                </div>
              </PSCard>
            );
          })}
        </div>
      ) : (
        // ─── List 视图 ───
        <div style={{
          border: '1px solid var(--ps-border-soft)',
          borderRadius: 4,
          overflow: 'hidden',
          background: 'var(--ps-bg-panel)',
        }}>
          {sortedProjects.map((p, i) => {
            const isSelected = selectedIds.has(p.id!);
            const isEditing = editingId === p.id;
            return (
              <div
                key={p.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '8px 12px',
                  borderBottom: i < sortedProjects.length - 1 ? '1px solid var(--ps-border-soft)' : 'none',
                  background: isSelected ? 'var(--ps-accent-soft)' : 'transparent',
                  transition: 'background 120ms',
                  cursor: isEditing ? 'default' : 'pointer',
                }}
                onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; }}
                onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                onClick={() => !isEditing && router.push(`/project/${p.id}`)}
              >
                <button
                  onClick={(e) => { e.stopPropagation(); toggleSelect(p.id!); }}
                  style={{
                    width: 16, height: 16, borderRadius: 2, padding: 0,
                    border: `1.5px solid ${isSelected ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
                    background: isSelected ? 'var(--ps-accent)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isSelected && <Check size={11} color="#fff" />}
                </button>

                <div style={{
                  width: 40, height: 40, borderRadius: 3,
                  background: 'var(--ps-bg-panel-alt)',
                  overflow: 'hidden', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {p.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <ImageIcon size={16} color="var(--ps-text-disabled)" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  {isEditing ? (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        autoFocus
                        className="ps-input"
                        value={editTitle}
                        onChange={e => setEditTitle(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') saveEdit();
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onClick={e => e.stopPropagation()}
                        style={{ flex: 1, fontSize: 12, height: 24 }}
                      />
                      <button onClick={(e) => { e.stopPropagation(); saveEdit(); }}
                        style={{ width: 24, height: 24, borderRadius: 3, border: 'none', background: 'var(--ps-accent)', color: '#fff', cursor: 'pointer' }}
                      ><Check size={11} /></button>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ps-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.title}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
                        {formatDate(p.updatedAt)}
                      </div>
                    </>
                  )}
                </div>

                {!isEditing && (
                  <>
                    <PSBadge>ID #{p.id}</PSBadge>
                    <button
                      onClick={(e) => { e.stopPropagation(); startEdit(p); }}
                      title="重命名"
                      style={{
                        width: 24, height: 24, borderRadius: 3,
                        border: 'none', background: 'transparent',
                        color: 'var(--ps-text-muted)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      <Edit3 size={11} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PSPage>
  );
}
