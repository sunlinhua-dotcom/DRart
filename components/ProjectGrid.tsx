'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Image as ImageIcon, Trash2, MoreHorizontal } from 'lucide-react';
import { getRecentProjects, createProject, deleteProject } from '@/app/actions/db-actions';
import type { Project } from '@/lib/db-types';

import { useConfirm } from '@/components/ConfirmProvider';

/**
 * ProjectGrid — 最近项目网格
 */
export default function ProjectGrid() {
  const [projects, setProjects] = useState<Project[]>([]);
  const router = useRouter();
  const confirm = useConfirm();

  useEffect(() => {
    getRecentProjects(12).then(setProjects);
  }, []);

  const handleCreate = async () => {
    const id = await createProject('未命名项目');
    router.push(`/project/${id}`);
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    const isConfirmed = await confirm({
      title: '删除项目',
      message: '确定删除此项目？所有画布历史和设置将不可恢复。',
      confirmText: '删除',
      danger: true
    });
    
    if (isConfirmed) {
      await deleteProject(id);
      setProjects(prev => prev.filter(p => p.id !== id));
    }
  };

  const formatDate = (d: Date) => {
    const date = new Date(d);
    return `${date.getMonth() + 1}/${date.getDate()}`;
  };

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
      gap: 16,
    }}>
      {/* 新建按钮 */}
      <button
        onClick={handleCreate}
        style={{
          minHeight: 200,
          borderRadius: 16,
          border: '2px dashed #e4e4e7',
          background: '#fafafa',
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          gap: 10,
          cursor: 'pointer',
          transition: 'all 0.2s',
          color: '#a1a1aa',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = '#06b6d4';
          e.currentTarget.style.color = '#06b6d4';
          e.currentTarget.style.background = '#f0fdfa';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = '#e4e4e7';
          e.currentTarget.style.color = '#a1a1aa';
          e.currentTarget.style.background = '#fafafa';
        }}
      >
        <Plus size={28} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>创建新画布</span>
      </button>

      {/* 项目卡片 */}
      {projects.map((p) => (
        <div
          key={p.id}
          onClick={() => router.push(`/project/${p.id}`)}
          style={{
            minHeight: 200,
            borderRadius: 16,
            border: '1px solid #f4f4f5',
            background: '#fff',
            overflow: 'hidden',
            cursor: 'pointer',
            transition: 'all 0.2s',
            display: 'flex', flexDirection: 'column',
            position: 'relative',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.08)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.boxShadow = 'none';
            e.currentTarget.style.transform = 'none';
          }}
        >
          {/* 缩略图 */}
          <div style={{
            flex: 1,
            background: '#f9fafb',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            minHeight: 140,
            overflow: 'hidden',
          }}>
            {p.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.thumbnail} alt={p.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <ImageIcon size={28} color="#d4d4d8" />
            )}
          </div>

          {/* 信息 */}
          <div style={{
            padding: '10px 14px',
            borderTop: '1px solid #f4f4f5',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div>
              <p style={{
                fontSize: 13, fontWeight: 600, color: '#18181b',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                maxWidth: 160,
              }}>
                {p.title}
              </p>
              <p style={{ fontSize: 11, color: '#a1a1aa', marginTop: 2 }}>
                {formatDate(p.updatedAt)}
              </p>
            </div>
            <button
              onClick={(e) => handleDelete(e, p.id!)}
              style={{
                width: 28, height: 28, borderRadius: 6,
                border: 'none', background: 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: '#d4d4d8',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.color = '#ef4444'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#d4d4d8'; }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}