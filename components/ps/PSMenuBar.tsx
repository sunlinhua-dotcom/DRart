'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { useWorkflowStore } from '@/lib/workflow-store';
import { getMarkActions } from '../MarkActionsContext';
import { useSession, signOut } from 'next-auth/react';
import { X } from 'lucide-react';

type MenuItem = {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  divider?: boolean;
  submenu?: MenuItem[];
};

type Menu = { label: string; items: MenuItem[] };

interface Props {
  projectId?: number;
}

/**
 * Photoshop-style top menu bar.
 * 28px high, dark neutral, with pull-down menus.
 */
export default function PSMenuBar({ projectId }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState<'shortcuts' | 'about' | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const {
    setShowExportPanel,
    generatedImages,
    canvasImage,
    inpaintHistory,
    popInpaintHistory,
    setLeftDockCollapsed,
    setRightDockCollapsed,
    leftDockCollapsed,
    rightDockCollapsed,
    setActiveTool,
  } = useAppStore();

  // 点击外部收起
  useEffect(() => {
    if (!openMenu) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [openMenu]);

  // 键盘快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) return;
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'e') { e.preventDefault(); setShowExportPanel(true); }
      else if (meta && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); /* redo 预留 */ }
      else if (meta && e.key.toLowerCase() === 'z') { e.preventDefault(); if (inpaintHistory.length > 0) popInpaintHistory(); }
      else if (e.key === 'Tab') { e.preventDefault(); setLeftDockCollapsed(!leftDockCollapsed); setRightDockCollapsed(!rightDockCollapsed); }
      else if (!meta) {
        // 工具快捷键
        const map: Record<string, Parameters<typeof setActiveTool>[0]> = {
          v: 'move', m: 'mark', w: 'magic', c: 'crop', e: 'eraser', t: 'text', h: 'hand', z: 'zoom',
        };
        const tool = map[e.key.toLowerCase()];
        if (tool) { e.preventDefault(); setActiveTool(tool); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inpaintHistory.length, popInpaintHistory, setShowExportPanel, setLeftDockCollapsed, setRightDockCollapsed, leftDockCollapsed, rightDockCollapsed, setActiveTool]);

  const downloadImage = useCallback(() => {
    const data = canvasImage || generatedImages[0]?.imageData;
    if (!data) return;
    const a = document.createElement('a');
    a.href = data;
    a.download = `superart-${Date.now()}.png`;
    a.click();
  }, [canvasImage, generatedImages]);

  const menus: Menu[] = [
    {
      label: '文件',
      items: [
        { label: '新建项目', shortcut: '⌘N', onClick: () => router.push('/') },
        { label: '打开…', shortcut: '⌘O', onClick: () => router.push('/projects') },
        { divider: true, label: '' },
        { label: '导出…', shortcut: '⌘E', onClick: () => setShowExportPanel(true), disabled: generatedImages.length === 0 },
        { label: '下载当前画布', shortcut: '⌘S', onClick: downloadImage, disabled: !canvasImage },
        { divider: true, label: '' },
        { label: '退出登录', onClick: async () => {
          try {
            useAppStore.getState().resetProjectScopedState();
            const wfMod = await import('@/lib/workflow-store');
            wfMod.useWorkflowStore.getState().clearWorkflow();
          } catch { /* */ }
          signOut({ callbackUrl: '/login' });
        }, disabled: !session?.user },
      ],
    },
    {
      label: '编辑',
      items: [
        { label: '撤销', shortcut: '⌘Z', onClick: () => { if (inpaintHistory.length > 0) popInpaintHistory(); }, disabled: inpaintHistory.length === 0 },
        { label: '重做', shortcut: '⌘⇧Z', disabled: true },
        { divider: true, label: '' },
        { label: '清空画布标记', onClick: () => {
          useAppStore.getState().clearMarkPins();
          useAppStore.getState().clearCanvasOverlays();
          useAppStore.getState().clearTextOverlays();
        }},
      ],
    },
    {
      label: '视图',
      items: [
        { label: leftDockCollapsed ? '显示左侧面板' : '隐藏左侧面板', onClick: () => setLeftDockCollapsed(!leftDockCollapsed) },
        { label: rightDockCollapsed ? '显示右侧面板' : '隐藏右侧面板', onClick: () => setRightDockCollapsed(!rightDockCollapsed) },
        { label: '隐藏所有面板', shortcut: 'Tab', onClick: () => { setLeftDockCollapsed(true); setRightDockCollapsed(true); } },
      ],
    },
    {
      label: '图像',
      items: [
        { label: '三视图（正/侧/背）', disabled: !canvasImage, onClick: () => useAppStore.getState().setActivePanelTab('workflow') },
        { label: '九视图（360°）', disabled: !canvasImage, onClick: () => useAppStore.getState().setActivePanelTab('workflow') },
        { divider: true, label: '' },
        { label: '移除背景', disabled: !canvasImage, onClick: () => getMarkActions().removeBackground?.() },
        { label: '画布扩展', disabled: !canvasImage, onClick: () => useAppStore.getState().setActiveTool('crop') },
        { label: '智能擦除', disabled: !canvasImage, onClick: () => useAppStore.getState().setActiveTool('eraser') },
      ],
    },
    {
      label: '图层',
      items: [
        { label: '上传素材图层', onClick: () => useAppStore.getState().setActivePanelTab('layers') },
        { label: '文字分离 (OCR)', disabled: !canvasImage, onClick: () => getMarkActions().textSeparate?.() },
        { label: '合并并重绘', disabled: !canvasImage, onClick: () => getMarkActions().mergeAndGenerate?.() },
      ],
    },
    {
      label: '窗口',
      items: [
        { label: '图层', onClick: () => useAppStore.getState().setActivePanelTab('layers') },
        { label: '历史', onClick: () => useAppStore.getState().setActivePanelTab('history') },
        { label: '属性', onClick: () => useAppStore.getState().setActivePanelTab('properties') },
        { label: 'AI 生成', onClick: () => useAppStore.getState().setActivePanelTab('generate') },
        { label: '品牌', onClick: () => useAppStore.getState().setActivePanelTab('brand') },
        { label: '版本', onClick: () => useAppStore.getState().setActivePanelTab('version') },
        { label: '脑图', onClick: () => useAppStore.getState().setActivePanelTab('workflow') },
      ],
    },
    {
      label: '帮助',
      items: [
        { label: '快捷键', onClick: () => setShowHelp('shortcuts') },
        { label: '关于 SUPERART', onClick: () => setShowHelp('about') },
      ],
    },
  ];

  return (
    <div
      ref={ref}
      style={{
        height: 'var(--ps-row-menu)',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        background: 'var(--ps-bg-menubar)',
        borderBottom: '1px solid var(--ps-border)',
        color: 'var(--ps-text-primary)',
        userSelect: 'none',
        fontSize: 'var(--ps-font-size-md)',
        paddingLeft: 6,
        position: 'relative',
        zIndex: 100,
      }}
    >
      {/* Logo */}
      <Link
        href="/"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '0 14px 0 6px',
          marginRight: 4,
          textDecoration: 'none',
          color: 'var(--ps-text-primary)',
          fontWeight: 700,
          fontSize: 11,
          letterSpacing: '1px',
          borderRight: '1px solid var(--ps-border)',
          height: '100%',
        }}
        title="返回首页"
      >
        <span style={{
          width: 18, height: 18, borderRadius: 3,
          background: 'linear-gradient(135deg, var(--ps-accent), #7c3aed)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 10, fontWeight: 900, color: '#fff',
        }}>S</span>
        SUPERART
      </Link>

      {menus.map((menu) => (
        <div key={menu.label} style={{ position: 'relative' }}>
          <button
            onClick={() => setOpenMenu(openMenu === menu.label ? null : menu.label)}
            onMouseEnter={() => { if (openMenu) setOpenMenu(menu.label); }}
            data-active={openMenu === menu.label}
            className="ps-menu-item"
            style={{
              background: openMenu === menu.label ? 'var(--ps-accent)' : 'transparent',
              color: openMenu === menu.label ? 'var(--ps-text-on-accent)' : 'var(--ps-text-primary)',
            }}
          >
            {menu.label}
          </button>
          {openMenu === menu.label && (
            <div
              style={{
                position: 'absolute',
                top: '100%', left: 0,
                minWidth: 200,
                background: 'var(--ps-bg-panel-header)',
                border: '1px solid var(--ps-border)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
                padding: '4px 0',
                zIndex: 200,
              }}
            >
              {menu.items.map((item, i) => (
                item.divider ? (
                  <div key={i} style={{ height: 1, margin: '4px 0', background: 'var(--ps-border-divider)' }} />
                ) : (
                  <button
                    key={i}
                    disabled={item.disabled}
                    onClick={() => {
                      item.onClick?.();
                      setOpenMenu(null);
                    }}
                    style={{
                      display: 'flex', alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%', minHeight: 24,
                      padding: '3px 16px',
                      background: 'transparent',
                      border: 'none',
                      color: item.disabled ? 'var(--ps-text-disabled)' : 'var(--ps-text-primary)',
                      fontSize: 'var(--ps-font-size-md)',
                      cursor: item.disabled ? 'not-allowed' : 'pointer',
                      textAlign: 'left',
                    }}
                    onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.style.background = 'var(--ps-accent)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <span>{item.label}</span>
                    {item.shortcut && (
                      <span style={{
                        marginLeft: 24,
                        color: item.disabled ? 'var(--ps-text-disabled)' : 'var(--ps-text-muted)',
                        fontSize: 'var(--ps-font-size-sm)',
                      }}>
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                )
              ))}
            </div>
          )}
        </div>
      ))}

      {/* 右侧 - 项目 ID + 用户 */}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, paddingRight: 10 }}>
        {projectId && (
          <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>项目 #{projectId}</span>
        )}
        {session?.user && (
          <>
            <span style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>{session.user.name?.split(' ')[0]}</span>
            {session.user.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.user.image}
                alt=""
                width={18}
                height={18}
                style={{ borderRadius: 999, border: '1px solid var(--ps-border-soft)' }}
              />
            )}
          </>
        )}
      </div>

      {/* 帮助弹层 */}
      {showHelp && (
        <HelpModal
          kind={showHelp}
          onClose={() => setShowHelp(null)}
        />
      )}
    </div>
  );
}

function HelpModal({ kind, onClose }: { kind: 'shortcuts' | 'about'; onClose: () => void }) {
  // 点击外部 + Esc 关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isShortcuts = kind === 'shortcuts';
  const SHORTCUTS: Array<{ k: string; v: string }> = [
    { k: 'V', v: '移动 / 选择' },
    { k: 'M', v: 'Mark 标记 — 点击 / 框选' },
    { k: 'W', v: '魔术棒 — 识别元素' },
    { k: 'C', v: '裁切 / 画布扩展' },
    { k: 'E', v: '智能擦除' },
    { k: 'T', v: '文字' },
    { k: 'H / Space', v: '抓手 — 平移画布' },
    { k: 'Z', v: '缩放（Ctrl/⌘+滚轮 指向缩放）' },
    { k: '⌘ / Ctrl + Z', v: '撤销画布操作' },
    { k: '⌘ / Ctrl + ⇧ Z', v: '重做' },
    { k: '⌘ / Ctrl + E', v: '导出' },
    { k: 'Tab', v: '隐藏 / 显示所有面板' },
    { k: 'Esc', v: '退出当前模式 / 关闭弹层' },
    { k: '←  →', v: '在父子节点间导航' },
    { k: '↑  ↓', v: '在兄弟节点间切换' },
    { k: 'Enter', v: '进入选中节点编辑' },
  ];

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isShortcuts ? 480 : 420,
          maxHeight: '80vh',
          borderRadius: 6,
          background: 'var(--ps-bg-panel)',
          border: '1px solid var(--ps-border)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
          color: 'var(--ps-text-primary)',
          overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }}
      >
        <div style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--ps-border)',
          background: 'var(--ps-bg-panel-header)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>
            {isShortcuts ? '快捷键' : '关于 SUPERART'}
          </span>
          <button
            onClick={onClose}
            style={{
              width: 22, height: 22, borderRadius: 3,
              border: 'none', background: 'transparent',
              color: 'var(--ps-text-secondary)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <X size={13} />
          </button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          {isShortcuts ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 16, rowGap: 8 }}>
              {SHORTCUTS.map((s, i) => (
                <div key={i} style={{ display: 'contents' }}>
                  <kbd style={{
                    padding: '2px 8px', borderRadius: 3,
                    background: 'var(--ps-bg-panel-alt)',
                    border: '1px solid var(--ps-border-soft)',
                    fontSize: 11, fontWeight: 600,
                    fontFamily: '"SF Mono", monospace',
                    color: 'var(--ps-text-primary)',
                    minWidth: 'max-content', textAlign: 'center',
                    height: 22, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  }}>{s.k}</kbd>
                  <span style={{ fontSize: 12, color: 'var(--ps-text-secondary)', alignSelf: 'center' }}>{s.v}</span>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 8,
                  background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 20, fontWeight: 900, color: '#fff',
                  boxShadow: '0 6px 20px rgba(99,102,241,0.4)',
                }}>S</div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>DIGIREPUB SUPERART</div>
                  <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 2 }}>v0.3.0 · AI 超级设计引擎</div>
                </div>
              </div>
              <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)', lineHeight: 1.7, margin: 0 }}>
                基于 Next.js 16 + Gemini 3.1 Flash Image / GPT Image 2 构建的 AI 设计代理平台。<br /><br />
                核心特性：<br />
                · N8N 网状画布 — 每次生成都是节点，向右挂子节点<br />
                · Mark 语义编辑 — 点选 + 框选两种模式<br />
                · 一键多视角 — 三视图 / 九视图<br />
                · 双模型路由 — Gemini Nano Banana 2 / OpenAI GPT-Image-2<br />
                · 完整图层系统 — 标记 / 素材 / 文字层
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
