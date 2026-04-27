'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Download, LogOut, LogIn } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { useSession, signOut, signIn } from 'next-auth/react';


/**
 * TopBar — 顶部导航栏
 * 品牌：DIGIREPUB SUPERART
 * 支持 Google OAuth 用户信息显示
 */
export default function TopBar() {
  const pathname = usePathname();
  const { setShowExportPanel, generatedImages } = useAppStore();
  const { data: session, status } = useSession();

  const isProjectPage = pathname.startsWith('/project/');

  const navItems = [
    { label: '首页', href: '/' },
    { label: '项目', href: '/projects' },
    { label: '设置', href: '/settings' },
  ];

  return (
    <header style={{
      height: 52, flexShrink: 0,
      display: 'flex', alignItems: 'center',
      padding: '0 20px',
      borderBottom: '1px solid #f4f4f5',
      background: '#fff',
    }}>
      {/* Logo */}
      <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, marginRight: 24 }}>
        {/* 动态渐变 Logo 图标 */}
        <div style={{
          width: 28, height: 28, borderRadius: 8,
          background: 'linear-gradient(135deg, #0ea5e9, #6366f1, #a855f7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative', overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(99,102,241,0.3)',
        }}>
          {/* 叠加菱形纹理 */}
          <div style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.15) 50%, transparent 70%)',
          }} />
          <span style={{
            fontSize: 14, fontWeight: 900, color: '#fff',
            fontFamily: 'var(--font-display), system-ui',
            letterSpacing: -0.5,
            position: 'relative', zIndex: 1,
          }}>
            S
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
          <span style={{
            fontSize: 9, fontWeight: 600, color: '#a1a1aa',
            letterSpacing: 2.5, textTransform: 'uppercase',
            fontFamily: 'var(--font-display), system-ui',
          }}>
            DIGIREPUB
          </span>
          <span style={{
            fontSize: 15, fontWeight: 800, color: '#18181b',
            letterSpacing: -0.3,
            fontFamily: 'var(--font-display), system-ui',
            background: 'linear-gradient(135deg, #18181b 60%, #6366f1)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>
            SUPERART
          </span>
        </div>
      </Link>

      {/* Navigation */}
      <nav style={{ display: 'flex', gap: 4 }}>
        {navItems.map(item => {
          const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                padding: '5px 12px', borderRadius: 7,
                fontSize: 13, fontWeight: isActive ? 600 : 500,
                color: isActive ? '#18181b' : '#71717a',
                background: isActive ? '#f4f4f5' : 'transparent',
                textDecoration: 'none',
                transition: 'all 0.15s',
              }}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* 右侧按钮区域 */}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* 导出按钮（项目页） */}
        {isProjectPage && generatedImages.length > 0 && (
          <button
            onClick={() => setShowExportPanel(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '5px 12px', borderRadius: 7,
              border: '1px solid #e4e4e7', background: '#fff',
              fontSize: 12, fontWeight: 600, color: '#52525b',
              cursor: 'pointer', transition: 'all 0.15s',
            }}
          >
            <Download size={13} />
            导出
          </button>
        )}

        {/* 用户登录状态 */}
        {status === 'loading' ? (
          <div style={{
            width: 28, height: 28, borderRadius: 999,
            background: '#f4f4f5',
            animation: 'pulse 1.5s ease-in-out infinite',
          }} />
        ) : session?.user ? (
          /* 已登录：显示头像 + 名字 + 登出 */
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#71717a', fontWeight: 500 }}>
              {session.user.name?.split(' ')[0]}
            </span>
            {/* 用户头像 */}
            {session.user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt={session.user.name || 'User'}
                width={28}
                height={28}
                style={{ borderRadius: 999, border: '1.5px solid #e4e4e7', objectFit: 'cover' }}
              />
            ) : (
              <div style={{
                width: 28, height: 28, borderRadius: 999,
                background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700, color: '#fff',
              }}>
                {session.user.name?.[0]?.toUpperCase() || 'U'}
              </div>
            )}
            {/* 登出按钮 */}
            <button
              onClick={async () => {
                try {
                  useAppStore.getState().resetProjectScopedState();
                  const wfMod = await import('@/lib/workflow-store');
                  wfMod.useWorkflowStore.getState().clearWorkflow();
                } catch { /* */ }
                signOut({ callbackUrl: '/login' });
              }}
              title="退出登录"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 28, height: 28, borderRadius: 7,
                border: '1px solid #f4f4f5', background: 'transparent',
                color: '#a1a1aa', cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          /* 未登录：显示登录按钮 */
          <button
            onClick={() => signIn('google')}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '5px 12px', borderRadius: 7,
              border: '1px solid #e4e4e7', background: '#fff',
              fontSize: 12, fontWeight: 600, color: '#3f3f46',
              cursor: 'pointer', transition: 'all 0.15s',
            }}
          >
            <LogIn size={13} />
            登录
          </button>
        )}
      </div>
    </header>
  );
}