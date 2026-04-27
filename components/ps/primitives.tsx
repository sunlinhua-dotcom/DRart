'use client';

/**
 * PS UI Primitives — 按 ux-ui-mastery 原则搭建的可复用深色 UI 组件库
 * 用于除 /project/[id] 外的所有页面（首页 / 项目列表 / 设置 / 登录）
 *
 * 规范：
 * - 8px 栅格（所有间距用 8 的倍数）
 * - 状态矩阵：hover / active / focus / disabled / empty / loading
 * - 色值来源：globals.css 的 --ps-* tokens
 * - 字号阶梯：10 / 11 / 12 / 13 / 14 / 18 / 24 / 32
 */

import { ReactNode } from 'react';
import Link from 'next/link';
import { useSession, signOut, signIn } from 'next-auth/react';
import { LogOut, LogIn, Languages } from 'lucide-react';
import PSShell from './PSShell';
import { useAppStore } from '@/lib/store';
import { useShallow } from 'zustand/react/shallow';
import { setLocale } from '@/lib/i18n';

// ─── 页面骨架 ──────────────────────────

interface PSPageProps {
  children: ReactNode;
  active?: 'home' | 'projects' | 'settings' | string;
  /** 是否让内容区限宽居中（默认是） */
  boxed?: boolean;
  maxWidth?: number;
}

export function PSPage({ children, active, boxed = true, maxWidth = 1040 }: PSPageProps) {
  return (
    <PSShell>
      <PSNavBar active={active} />
      <div style={{
        flex: 1,
        overflow: 'auto',
        background: 'var(--ps-bg-canvas)',
        color: 'var(--ps-text-primary)',
      }}>
        {boxed ? (
          <div style={{ maxWidth, margin: '0 auto', padding: '32px 24px 80px' }}>
            {children}
          </div>
        ) : children}
      </div>
    </PSShell>
  );
}

// ─── 顶部导航栏（所有非 project 页面共用）────────

export function PSNavBar({ active }: { active?: string }) {
  const { data: session, status } = useSession();

  const isAuthed = status === 'authenticated';
  const items = [
    { label: '首页', href: '/', key: 'home' },
    { label: '项目', href: '/projects', key: 'projects' },
    { label: '设置', href: '/settings', key: 'settings' },
    ...(isAuthed ? [{ label: '账号', href: '/account', key: 'account' }] : []),
  ];

  return (
    <div style={{
      height: 'var(--ps-row-menu)',
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      background: 'var(--ps-bg-menubar)',
      borderBottom: '1px solid var(--ps-border)',
      color: 'var(--ps-text-primary)',
      userSelect: 'none',
      fontSize: 'var(--ps-font-size-md)',
      padding: '0 10px',
      flex: '0 0 var(--ps-row-menu)',
    }}>
      <Link href="/" style={{
        display: 'flex', alignItems: 'center', gap: 7, textDecoration: 'none',
        color: 'var(--ps-text-primary)', fontWeight: 700, fontSize: 11, letterSpacing: '1px',
        padding: '0 14px 0 0', borderRight: '1px solid var(--ps-border)',
        height: '100%', marginRight: 6,
      }}>
        <span style={{
          width: 18, height: 18, borderRadius: 3,
          background: 'linear-gradient(135deg, var(--ps-accent), #7c3aed)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 10, fontWeight: 900, color: '#fff',
        }}>S</span>
        SUPERART
      </Link>

      {items.map(item => {
        const isActive = active === item.key;
        return (
          <Link
            key={item.key}
            href={item.href}
            style={{
              height: 22,
              padding: '0 12px',
              display: 'inline-flex',
              alignItems: 'center',
              borderRadius: 3,
              fontSize: 11, fontWeight: isActive ? 600 : 500,
              color: isActive ? 'var(--ps-text-on-accent)' : 'var(--ps-text-primary)',
              background: isActive ? 'var(--ps-accent)' : 'transparent',
              textDecoration: 'none',
              marginRight: 2,
              transition: 'background 120ms ease',
            }}
          >
            {item.label}
          </Link>
        );
      })}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, paddingRight: 4 }}>
        <LanguageToggle />
        {status === 'loading' ? (
          <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>加载中…</span>
        ) : session?.user ? (
          <>
            <span style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>
              {session.user.name?.split(' ')[0]}
            </span>
            {session.user.image && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={session.user.image} alt="" width={18} height={18}
                style={{ borderRadius: 999, border: '1px solid var(--ps-border-soft)' }} />
            )}
            <button
              onClick={async () => {
                // 切账号前清掉 project-scoped state + workflow,避免下个登录用户看到上个用户的画布/节点残留
                try {
                  useAppStore.getState().resetProjectScopedState();
                  const wfMod = await import('@/lib/workflow-store');
                  wfMod.useWorkflowStore.getState().clearWorkflow();
                } catch { /* store may be empty */ }
                signOut({ callbackUrl: '/login' });
              }}
              title="退出登录"
              style={{
                width: 22, height: 22, borderRadius: 3,
                border: 'none', background: 'transparent',
                color: 'var(--ps-text-secondary)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <LogOut size={12} />
            </button>
          </>
        ) : (
          <button
            onClick={() => signIn('google')}
            className="ps-btn"
            data-variant="primary"
          >
            <LogIn size={11} />
            登录
          </button>
        )}
      </div>
    </div>
  );
}

// ─── 语言切换 ────────────────────────

function LanguageToggle() {
  const locale = useAppStore(s => s.locale);
  const next = locale === 'zh-CN' ? 'en' : 'zh-CN';
  return (
    <button
      onClick={() => setLocale(next)}
      title={locale === 'zh-CN' ? 'Switch to English' : '切换到中文'}
      style={{
        height: 22, padding: '0 8px',
        display: 'inline-flex', alignItems: 'center', gap: 4,
        borderRadius: 3,
        border: 'none', background: 'transparent',
        color: 'var(--ps-text-secondary)',
        cursor: 'pointer', fontSize: 10, fontWeight: 600,
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; e.currentTarget.style.color = 'var(--ps-text-primary)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--ps-text-secondary)'; }}
    >
      <Languages size={11} />
      {locale === 'zh-CN' ? 'EN' : '中'}
    </button>
  );
}

// ─── 标题 ───────────────────────────

interface PSHeadingProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  level?: 'h1' | 'h2';
}

export function PSHeading({ title, subtitle, icon, action, level = 'h1' }: PSHeadingProps) {
  const size = level === 'h1' ? 24 : 16;
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 16,
      marginBottom: 24,
    }}>
      <div>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          {icon && <span style={{ color: 'var(--ps-accent)' }}>{icon}</span>}
          <h1 style={{
            fontSize: size, fontWeight: 800,
            color: 'var(--ps-text-primary)',
            margin: 0, letterSpacing: -0.3,
          }}>{title}</h1>
        </div>
        {subtitle && (
          <p style={{
            fontSize: 12, color: 'var(--ps-text-muted)',
            marginTop: 6, marginLeft: icon ? 26 : 0,
            lineHeight: 1.6,
          }}>{subtitle}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

// ─── 卡片 ─────────────────────────────

interface PSCardProps {
  children: ReactNode;
  padding?: number;
  interactive?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export function PSCard({ children, padding = 16, interactive, onClick, style }: PSCardProps) {
  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--ps-bg-panel)',
        border: '1px solid var(--ps-border-soft)',
        borderRadius: 6,
        padding,
        cursor: interactive ? 'pointer' : 'default',
        transition: 'all 150ms ease',
        ...style,
      }}
      onMouseEnter={interactive ? (e) => {
        e.currentTarget.style.borderColor = 'var(--ps-accent)';
        e.currentTarget.style.transform = 'translateY(-1px)';
        e.currentTarget.style.boxShadow = '0 6px 22px rgba(0,0,0,0.35)';
      } : undefined}
      onMouseLeave={interactive ? (e) => {
        e.currentTarget.style.borderColor = 'var(--ps-border-soft)';
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = 'none';
      } : undefined}
    >
      {children}
    </div>
  );
}

// ─── 段落标题（section header within a page）─────

export function PSSectionTitle({ icon, title, description, right }: {
  icon?: ReactNode; title: string; description?: string; right?: ReactNode;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'baseline',
      justifyContent: 'space-between', gap: 12,
      marginBottom: 12,
    }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon && <span style={{ color: 'var(--ps-accent)' }}>{icon}</span>}
          <h2 style={{
            fontSize: 13, fontWeight: 700,
            color: 'var(--ps-text-primary)',
            margin: 0,
            textTransform: 'uppercase', letterSpacing: 0.5,
          }}>{title}</h2>
        </div>
        {description && (
          <p style={{
            fontSize: 11, color: 'var(--ps-text-muted)',
            marginTop: 2, marginLeft: icon ? 20 : 0,
          }}>{description}</p>
        )}
      </div>
      {right}
    </div>
  );
}

// ─── 空状态 ───────────────────────────

export function PSEmptyState({
  icon, title, description, action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div style={{
      padding: '48px 24px',
      textAlign: 'center',
      border: '1px dashed var(--ps-border-soft)',
      borderRadius: 6,
      background: 'var(--ps-bg-panel)',
      color: 'var(--ps-text-muted)',
    }}>
      {icon && (
        <div style={{
          display: 'inline-flex',
          color: 'var(--ps-text-disabled)',
          marginBottom: 16,
        }}>
          {icon}
        </div>
      )}
      <h3 style={{
        fontSize: 14, fontWeight: 700,
        color: 'var(--ps-text-primary)',
        marginBottom: 6, margin: 0,
      }}>{title}</h3>
      {description && (
        <p style={{
          fontSize: 12, color: 'var(--ps-text-muted)',
          marginTop: 6, maxWidth: 340, margin: '6px auto 0',
          lineHeight: 1.6,
        }}>{description}</p>
      )}
      {action && <div style={{ marginTop: 18 }}>{action}</div>}
    </div>
  );
}

// ─── 指标卡 ─────────────────────────

export function PSMetric({
  icon, label, value, hint, accent,
}: {
  icon?: ReactNode;
  label: string;
  value: string | number;
  hint?: string;
  accent?: 'primary' | 'success' | 'warning' | 'danger';
}) {
  const accentColor =
    accent === 'success' ? 'var(--ps-success)' :
    accent === 'warning' ? 'var(--ps-warning)' :
    accent === 'danger' ? 'var(--ps-danger)' :
    'var(--ps-accent)';

  return (
    <div style={{
      padding: 16,
      background: 'var(--ps-bg-panel)',
      border: '1px solid var(--ps-border-soft)',
      borderRadius: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        {icon && <span style={{ color: accentColor }}>{icon}</span>}
        <span style={{
          fontSize: 11, color: 'var(--ps-text-muted)',
          textTransform: 'uppercase', letterSpacing: 0.5,
          fontWeight: 600,
        }}>{label}</span>
      </div>
      <div style={{
        fontSize: 22, fontWeight: 800,
        color: 'var(--ps-text-primary)',
        fontFamily: '"SF Mono", "Fira Code", monospace',
        letterSpacing: -0.5,
      }}>
        {value}
      </div>
      {hint && (
        <div style={{
          fontSize: 10, color: accentColor,
          marginTop: 4, fontWeight: 600,
        }}>
          {hint}
        </div>
      )}
    </div>
  );
}

// ─── Badge ─────────────────────────

export function PSBadge({
  children, tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
}) {
  const palettes = {
    neutral: { bg: 'var(--ps-bg-panel-alt)', fg: 'var(--ps-text-secondary)' },
    primary: { bg: 'var(--ps-accent-soft)', fg: 'var(--ps-accent)' },
    success: { bg: 'rgba(51,171,132,0.15)', fg: 'var(--ps-success)' },
    warning: { bg: 'rgba(245,166,35,0.15)', fg: 'var(--ps-warning)' },
    danger: { bg: 'rgba(227,72,80,0.15)', fg: 'var(--ps-danger)' },
  } as const;
  const p = palettes[tone];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px',
      fontSize: 10, fontWeight: 600,
      borderRadius: 3,
      background: p.bg, color: p.fg,
    }}>
      {children}
    </span>
  );
}
