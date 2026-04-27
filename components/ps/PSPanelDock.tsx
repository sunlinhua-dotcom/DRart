'use client';

import { useAppStore } from '@/lib/store';
import { ReactNode } from 'react';
import {
  Layers, Clock, Settings2, Sparkles, Award, History, Network,
  ChevronsRight,
} from 'lucide-react';

export interface PanelTab {
  id: string;
  label: string;
  icon: ReactNode;
  content: ReactNode;
}

interface Props {
  tabs: PanelTab[];
}

/**
 * Right-side tabbed panel dock.
 * When collapsed, shows only icon strip.
 */
export default function PSPanelDock({ tabs }: Props) {
  const activePanelTab = useAppStore(s => s.activePanelTab);
  const setActivePanelTab = useAppStore(s => s.setActivePanelTab);
  const collapsed = useAppStore(s => s.rightDockCollapsed);
  const setCollapsed = useAppStore(s => s.setRightDockCollapsed);

  const active = tabs.find(t => t.id === activePanelTab) ?? tabs[0];

  if (collapsed) {
    return (
      <div
        style={{
          width: 'var(--ps-w-dock-compact)',
          flexShrink: 0,
          background: 'var(--ps-bg-panel-header)',
          borderLeft: '1px solid var(--ps-border)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '4px 0',
          gap: 2,
        }}
      >
        <button
          className="ps-tool-btn"
          title="展开面板"
          onClick={() => setCollapsed(false)}
        >
          <ChevronsRight size={15} style={{ transform: 'rotate(180deg)' }} />
        </button>
        <div style={{ height: 1, width: 28, background: 'var(--ps-border-divider)', margin: '4px 0' }} />
        {tabs.map(t => (
          <button
            key={t.id}
            className="ps-tool-btn"
            data-active={activePanelTab === t.id}
            title={t.label}
            onClick={() => { setActivePanelTab(t.id); setCollapsed(false); }}
          >
            {t.icon}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        width: 'var(--ps-w-dock-expanded)',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--ps-bg-panel)',
        borderLeft: '1px solid var(--ps-border)',
        overflow: 'hidden',
      }}
    >
      {/* Tabs row — 紧凑但完整显示 icon + label */}
      <div
        style={{
          height: 32,
          flexShrink: 0,
          display: 'flex',
          background: 'var(--ps-bg-panel-header)',
          borderBottom: '1px solid var(--ps-border)',
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
        }}
      >
        {tabs.map(t => (
          <button
            key={t.id}
            data-active={activePanelTab === t.id}
            onClick={() => setActivePanelTab(t.id)}
            title={t.label}
            style={{
              flexShrink: 0,
              height: '100%',
              padding: '0 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: activePanelTab === t.id ? 600 : 500,
              color: activePanelTab === t.id ? 'var(--ps-text-primary)' : 'var(--ps-text-secondary)',
              background: activePanelTab === t.id ? 'var(--ps-bg-panel)' : 'transparent',
              border: 'none',
              borderRight: '1px solid var(--ps-border)',
              borderTop: activePanelTab === t.id ? '2px solid var(--ps-accent)' : '2px solid transparent',
              cursor: 'pointer',
              userSelect: 'none',
              whiteSpace: 'nowrap',
              transition: 'background 120ms ease, color 120ms ease',
            }}
            onMouseEnter={(e) => {
              if (activePanelTab !== t.id) {
                e.currentTarget.style.background = 'var(--ps-bg-panel-alt)';
                e.currentTarget.style.color = 'var(--ps-text-primary)';
              }
            }}
            onMouseLeave={(e) => {
              if (activePanelTab !== t.id) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--ps-text-secondary)';
              }
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
        <button
          title="收起面板"
          style={{
            marginLeft: 'auto', flexShrink: 0,
            width: 26, height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent',
            border: 'none', borderLeft: '1px solid var(--ps-border)',
            color: 'var(--ps-text-secondary)',
            cursor: 'pointer',
          }}
          onClick={() => setCollapsed(true)}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; e.currentTarget.style.color = 'var(--ps-text-primary)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--ps-text-secondary)'; }}
        >
          <ChevronsRight size={13} />
        </button>
      </div>

      {/* Body */}
      <div style={{
        flex: 1, overflow: 'auto',
        background: 'var(--ps-bg-panel)',
        color: 'var(--ps-text-primary)',
      }}>
        {active.content}
      </div>
    </div>
  );
}

/** Preset icons for common tabs to keep call-sites concise. */
export const TabIcons = {
  layers: <Layers size={13} />,
  history: <Clock size={13} />,
  properties: <Settings2 size={13} />,
  generate: <Sparkles size={13} />,
  brand: <Award size={13} />,
  version: <History size={13} />,
  workflow: <Network size={13} />,
};
