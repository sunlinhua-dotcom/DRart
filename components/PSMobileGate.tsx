'use client';

// ============================================
// PSMobileGate (M6.3) — < 768px 降级页
// 编辑器 SmartCanvas/WorkflowCanvas 太重,移动端无法完整体验
// 用 viewport 检测,< 768 显示降级页(项目列表 + 提示用桌面端)
// ============================================

import { useEffect, useState } from 'react';

export default function PSMobileGate({ children }: { children: React.ReactNode }) {
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  if (!mounted) return <>{children}</>;
  if (!isMobile) return <>{children}</>;

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      background: 'var(--ps-bg-app)',
      color: 'var(--ps-text-primary)',
      fontFamily: 'var(--font-sans), system-ui',
      textAlign: 'center',
    }}>
      <div style={{
        width: 72, height: 72, borderRadius: 14,
        background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 18,
      }}>
        <span style={{ fontSize: 32, fontWeight: 900, color: '#fff' }}>S</span>
      </div>
      <h1 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>SUPERART</h1>
      <p style={{ fontSize: 13, color: 'var(--ps-text-secondary)', maxWidth: 280, lineHeight: 1.6 }}>
        编辑器需要更大屏幕。<br />
        请用 <strong>桌面端浏览器</strong> 打开:
      </p>
      <code style={{
        display: 'inline-block',
        marginTop: 12,
        padding: '6px 12px',
        borderRadius: 4,
        background: 'var(--ps-bg-panel)',
        border: '1px solid var(--ps-border-soft)',
        fontSize: 12,
        color: 'var(--ps-accent)',
      }}>
        {typeof window !== 'undefined' ? window.location.host : 'superart.app'}
      </code>
      <a href="/account" style={{
        marginTop: 24,
        fontSize: 12,
        color: 'var(--ps-text-secondary)',
        textDecoration: 'none',
        borderBottom: '1px dashed var(--ps-text-muted)',
      }}>
        我的账号 →
      </a>
    </div>
  );
}
