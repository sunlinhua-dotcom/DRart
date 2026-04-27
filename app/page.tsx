'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import PromptInput from '@/components/PromptInput';
import QuickTags from '@/components/QuickTags';
import { PSPage, PSCard, PSBadge, PSEmptyState } from '@/components/ps/primitives';
import { createProject, getRecentProjects, deleteProject } from '@/app/actions/db-actions';
import { useAppStore } from '@/lib/store';
import { useConfirm } from '@/components/ConfirmProvider';
import {
  LogIn, Plus, Trash2, Image as ImageIcon, FolderOpen, ArrowRight,
  Network, Crosshair, Sparkles, Zap,
} from 'lucide-react';
import type { Project } from '@/lib/db-types';

export default function HomePage() {
  const router = useRouter();
  const { status } = useSession();
  const { setSelectedTag, selectedAspectRatio } = useAppStore();
  const [tag, setTag] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();
  const isAuthed = status === 'authenticated';

  useEffect(() => {
    if (!isAuthed) { setProjects([]); setLoading(false); return; }
    setLoading(true);
    getRecentProjects(8).then(list => { setProjects(list); setLoading(false); });
  }, [isAuthed]);

  const handleSubmit = useCallback(async (prompt: string, images: string[]) => {
    if (!prompt.trim()) return;
    if (!isAuthed) { router.push('/login'); return; }
    const title = prompt.length > 20 ? prompt.slice(0, 20) + '...' : prompt;
    try {
      const projectId = await createProject(title);
      const params = new URLSearchParams({ prompt });
      if (tag) params.set('tag', tag);
      if (selectedAspectRatio !== '1:1') params.set('ratio', selectedAspectRatio);
      if (images.length > 0) params.set('hasImages', 'true');
      router.push(`/project/${projectId}?${params.toString()}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHENTICATED') router.push('/login');
      else console.error(err);
    }
  }, [router, tag, selectedAspectRatio, isAuthed]);

  const handleTagSelect = useCallback((t: string) => {
    const newTag = t || null;
    setTag(newTag);
    setSelectedTag(newTag);
  }, [setSelectedTag]);

  const handleDelete = useCallback(async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    const ok = await confirm({ title: '删除项目', message: '确定删除此项目？', confirmText: '删除', danger: true });
    if (ok) {
      await deleteProject(id);
      setProjects(prev => prev.filter(p => p.id !== id));
    }
  }, [confirm]);

  // 用 useMemo 锁定本次"渲染窗口"的现在；只随 projects 引用变化才更新
  // eslint-disable-next-line react-hooks/purity, react-hooks/exhaustive-deps
  const renderNowMs = useMemo(() => Date.now(), [projects.length]);
  const formatDate = useCallback((d: Date) => {
    const date = new Date(d);
    const diffH = (renderNowMs - date.getTime()) / 3600000;
    if (diffH < 1) return '刚刚';
    if (diffH < 24) return `${Math.floor(diffH)} 小时前`;
    if (diffH < 168) return `${Math.floor(diffH / 24)} 天前`;
    return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
  }, [renderNowMs]);

  return (
    <PSPage active="home" boxed={false}>
      {/* Hero */}
      <section style={{
        padding: '40px 24px 24px',
        textAlign: 'center',
        maxWidth: 760,
        margin: '0 auto',
      }}>
        <PSBadge tone="primary">
          <Sparkles size={10} /> Powered by Gemini 3.1 Flash Image
        </PSBadge>

        <h1 style={{
          fontSize: 'clamp(32px, 5vw, 48px)',
          fontWeight: 900,
          letterSpacing: -2,
          lineHeight: 1.05,
          margin: '12px 0 8px',
          color: 'var(--ps-text-primary)',
          fontFamily: 'var(--font-display), system-ui',
        }}>
          SUPER<span style={{
            background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>ART</span>
        </h1>
        <p style={{
          fontSize: 13, color: 'var(--ps-text-secondary)',
          lineHeight: 1.6, margin: '0 auto 20px', maxWidth: 480,
        }}>
          下一代 <strong style={{ color: 'var(--ps-text-primary)' }}>AI 语义设计引擎</strong>
          {' · '}
          精准标记 · N8N 网状画布 · 生产级 Photoshop 工作台
        </p>

        {/* 输入框 */}
        <div style={{ width: '100%', maxWidth: 620, margin: '0 auto 12px' }}>
          <PromptInput
            onSubmit={handleSubmit}
            placeholder={isAuthed ? '描述你想创作的设计…' : '登录后解锁创作功能'}
            showRatioSelector
            theme="dark"
            disabled={!isAuthed}
          />
        </div>

        {/* 标签 */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <QuickTags theme="dark" onSelect={handleTagSelect} selected={tag} />
        </div>

        {!isAuthed && (
          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center', gap: 10 }}>
            <Link href="/login" className="ps-btn" data-variant="primary" style={{ height: 36, padding: '0 20px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <LogIn size={12} />
              登录
            </Link>
            <Link href="/register" className="ps-btn" style={{ height: 36, padding: '0 20px', fontSize: 13, display: 'inline-flex', alignItems: 'center' }}>
              注册新账号
            </Link>
          </div>
        )}
        {!isAuthed && (
          <p style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 10 }}>
            项目按账号隔离 · 他人无法访问
          </p>
        )}
      </section>

      {/* 特性网格 */}
      <section style={{
        maxWidth: 960, margin: '0 auto', padding: '4px 24px 24px',
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
        }}>
          <FeatureCard
            icon={<Network size={16} />}
            title="N8N 网状画布"
            description="每次生成都成为一个节点，父节点向右挂子节点，创作脉络一目了然"
            accent="#6366f1"
          />
          <FeatureCard
            icon={<Crosshair size={16} />}
            title="Mark 语义编辑"
            description="点击图中任意位置 + 自然语言指令 → AI 精准编辑该区域"
            accent="#10b981"
          />
          <FeatureCard
            icon={<Zap size={16} />}
            title="一键多视角"
            description="三视图 / 九视图 360° 一键生成，批量挂载为子节点"
            accent="#f59e0b"
          />
        </div>
      </section>

      {/* 最近工作区 — 仅已登录显示;未登录不再额外塞 EmptyState 卡(Hero 已有 CTA) */}
      {isAuthed && (
        <section style={{ maxWidth: 1100, margin: '0 auto', padding: '8px 24px 60px' }}>
          <div style={{
            display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', marginBottom: 16,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderOpen size={15} color="var(--ps-accent)" />
              <h2 style={{
                fontSize: 13, fontWeight: 700,
                color: 'var(--ps-text-primary)',
                textTransform: 'uppercase', letterSpacing: 0.5,
                margin: 0,
              }}>最近工作区</h2>
            </div>
            <Link href="/projects" style={{
              fontSize: 11, color: 'var(--ps-accent)',
              textDecoration: 'none',
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              全部项目 <ArrowRight size={11} />
            </Link>
          </div>

          {loading ? (
            <PSEmptyState
              title="加载中…"
              description="正在读取你的项目"
            />
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: 10,
            }}>
              {/* 新建卡片 */}
              <button
                onClick={async () => {
                  const id = await createProject('未命名项目');
                  router.push(`/project/${id}`);
                }}
                style={{
                  minHeight: 160, padding: 0,
                  borderRadius: 6,
                  border: '1.5px dashed var(--ps-border-soft)',
                  background: 'var(--ps-bg-panel-alt)',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center', gap: 8,
                  cursor: 'pointer', transition: 'all 0.15s',
                  color: 'var(--ps-text-muted)',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--ps-accent)';
                  e.currentTarget.style.color = 'var(--ps-accent)';
                  e.currentTarget.style.background = 'var(--ps-accent-soft)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--ps-border-soft)';
                  e.currentTarget.style.color = 'var(--ps-text-muted)';
                  e.currentTarget.style.background = 'var(--ps-bg-panel-alt)';
                }}
              >
                <Plus size={24} />
                <span style={{ fontSize: 11, fontWeight: 600 }}>新建画布</span>
              </button>

              {projects.map(p => (
                <PSCard
                  key={p.id}
                  interactive
                  padding={0}
                  onClick={() => router.push(`/project/${p.id}`)}
                  style={{ overflow: 'hidden' }}
                >
                  <div style={{
                    width: '100%', paddingTop: '62%', position: 'relative',
                    background: 'var(--ps-bg-panel-alt)',
                    overflow: 'hidden',
                  }}>
                    {p.thumbnail ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={p.thumbnail} alt={p.title}
                        style={{
                          position: 'absolute', top: 0, left: 0,
                          width: '100%', height: '100%', objectFit: 'cover',
                        }} />
                    ) : (
                      <div style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <ImageIcon size={24} color="var(--ps-text-disabled)" />
                      </div>
                    )}
                  </div>
                  <div style={{
                    padding: '8px 10px',
                    borderTop: '1px solid var(--ps-border-soft)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{
                        fontSize: 11, fontWeight: 600,
                        color: 'var(--ps-text-primary)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>{p.title}</div>
                      <div style={{ fontSize: 9, color: 'var(--ps-text-muted)', marginTop: 1 }}>
                        {formatDate(p.updatedAt)}
                      </div>
                    </div>
                    <button
                      onClick={(e) => handleDelete(e, p.id!)}
                      style={{
                        width: 20, height: 20, borderRadius: 3,
                        border: 'none', background: 'transparent',
                        color: 'var(--ps-text-muted)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--ps-danger)'; e.currentTarget.style.color = '#fff'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--ps-text-muted)'; }}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </PSCard>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Footer */}
      <div style={{
        padding: '12px 20px',
        fontSize: 10, color: 'var(--ps-text-disabled)',
        textAlign: 'center',
        borderTop: '1px solid var(--ps-border)',
        background: 'var(--ps-bg-statusbar)',
      }}>
        DIGIREPUB SUPERART · v0.3.0 · 基于 Gemini 3.1 Flash Image
      </div>
    </PSPage>
  );
}

function FeatureCard({ icon, title, description, accent }: {
  icon: React.ReactNode; title: string; description: string; accent: string;
}) {
  return (
    <div style={{
      padding: 14,
      background: 'var(--ps-bg-panel-header)',
      border: '1px solid var(--ps-border)',
      borderRadius: 6,
      borderLeft: `3px solid ${accent}`,
      boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
    }}>
      <div style={{
        width: 30, height: 30, borderRadius: 4,
        background: `${accent}28`, color: accent,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 10,
      }}>
        {icon}
      </div>
      <div style={{
        fontSize: 12, fontWeight: 700, color: 'var(--ps-text-primary)',
        marginBottom: 4,
      }}>{title}</div>
      <div style={{
        fontSize: 11, color: 'var(--ps-text-secondary)',
        lineHeight: 1.6,
      }}>{description}</div>
    </div>
  );
}
