'use client';

import { useState, useRef, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { ASPECT_RATIOS, ASPECT_RATIO_GROUPS } from '@/lib/api';

interface Props {
  theme?: 'light' | 'dark';
}

/**
 * AspectRatioSelector — NANO2 全比例选择器
 * v2: 支持 light / dark 双主题
 */
export default function AspectRatioSelector({ theme = 'light' }: Props) {
  const { selectedAspectRatio, setSelectedAspectRatio } = useAppStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const dark = theme === 'dark';

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const current = ASPECT_RATIOS.find(r => r.value === selectedAspectRatio) || ASPECT_RATIOS[0];

  // 主题色值
  const triggerBg = dark ? (open ? 'var(--ps-bg-panel-header)' : 'var(--ps-bg-panel-alt)') : (open ? '#f4f4f5' : '#fff');
  const triggerBorder = dark ? '1px solid var(--ps-border-soft)' : '1px solid #e4e4e7';
  const triggerColor = dark ? 'var(--ps-text-primary)' : '#52525b';
  const previewBorder = dark ? 'var(--ps-accent)' : '#6366f1';
  const previewBg = dark ? 'rgba(38,128,235,0.15)' : 'rgba(99,102,241,0.08)';
  const panelBg = dark ? 'var(--ps-bg-panel-header)' : '#fff';
  const panelBorder = dark ? '1px solid var(--ps-border)' : '1px solid #e4e4e7';
  const groupLabelColor = dark ? 'var(--ps-text-muted)' : '#d4d4d8';
  const metaColor = dark ? 'var(--ps-text-secondary)' : '#a1a1aa';

  return (
    <div ref={ref} style={{ position: 'relative', zIndex: open ? 100 : 'auto' }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          padding: dark ? '3px 8px' : '5px 10px',
          borderRadius: dark ? 4 : 8,
          border: triggerBorder,
          background: triggerBg,
          fontSize: dark ? 11 : 12,
          fontWeight: 600,
          color: triggerColor,
          cursor: 'pointer', transition: 'all 0.15s',
          whiteSpace: 'nowrap',
        }}
        title="选择图片比例"
      >
        <div style={{ width: 14, height: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            width: current.w > current.h ? 12 : Math.max(3, Math.round(12 * current.w / current.h)),
            height: current.h > current.w ? 12 : Math.max(3, Math.round(12 * current.h / current.w)),
            border: `1.5px solid ${previewBorder}`,
            borderRadius: 2,
            background: previewBg,
          }} />
        </div>
        {current.label}
        <svg width="9" height="9" viewBox="0 0 10 10" style={{ opacity: 0.5, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
          <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute',
          top: '100%', left: '50%',
          transform: 'translateX(-50%)',
          marginTop: 6,
          width: 280, maxHeight: 340,
          overflowY: 'auto',
          padding: 10,
          borderRadius: dark ? 4 : 14,
          background: panelBg,
          border: panelBorder,
          boxShadow: dark ? '0 8px 28px rgba(0,0,0,0.6)' : '0 12px 40px rgba(0,0,0,0.12)',
          zIndex: 100,
        }}>
          <p style={{ fontSize: 10, fontWeight: 700, color: metaColor, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            NANO2 原生比例 · {ASPECT_RATIOS.length} 种
          </p>

          {ASPECT_RATIO_GROUPS.map(group => {
            const items = ASPECT_RATIOS.filter(r => r.group === group.key);
            if (items.length === 0) return null;
            return (
              <div key={group.key} style={{ marginBottom: 8 }}>
                <p style={{ fontSize: 10, fontWeight: 600, color: groupLabelColor, marginBottom: 4, paddingLeft: 2 }}>
                  {group.label}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {items.map(ratio => {
                    const isSelected = ratio.value === selectedAspectRatio;
                    const btnBg = dark
                      ? (isSelected ? 'var(--ps-accent-soft)' : 'var(--ps-bg-panel-alt)')
                      : (isSelected ? '#eef2ff' : '#fafafa');
                    const btnBorder = dark
                      ? (isSelected ? '1.5px solid var(--ps-accent)' : '1px solid var(--ps-border-soft)')
                      : (isSelected ? '1.5px solid #6366f1' : '1px solid #f4f4f5');
                    const btnColor = dark
                      ? (isSelected ? 'var(--ps-accent)' : 'var(--ps-text-secondary)')
                      : (isSelected ? '#4f46e5' : '#71717a');
                    return (
                      <button
                        key={ratio.value}
                        onClick={() => { setSelectedAspectRatio(ratio.value); setOpen(false); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 5,
                          padding: '4px 8px', borderRadius: dark ? 3 : 7,
                          border: btnBorder,
                          background: btnBg,
                          color: btnColor,
                          fontSize: 11, fontWeight: isSelected ? 700 : 500,
                          cursor: 'pointer', transition: 'all 0.15s',
                        }}
                      >
                        <div style={{
                          width: ratio.w > ratio.h ? 10 : Math.max(2, Math.round(10 * ratio.w / ratio.h)),
                          height: ratio.h > ratio.w ? 10 : Math.max(2, Math.round(10 * ratio.h / ratio.w)),
                          border: `1.5px solid ${isSelected ? previewBorder : (dark ? 'var(--ps-text-muted)' : '#d4d4d8')}`,
                          borderRadius: 1.5,
                          flexShrink: 0,
                        }} />
                        {ratio.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
