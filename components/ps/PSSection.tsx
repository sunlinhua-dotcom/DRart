'use client';

import { ReactNode, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface Props {
  title: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  right?: ReactNode;
  children: ReactNode;
}

/**
 * Collapsible section inside a PS panel. Used to group
 * related controls (e.g. "品牌 DNA", "版本快照") when we
 * stack multiple tools in a single tab panel.
 */
export default function PSSection({ title, icon, defaultOpen = true, right, children }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ borderBottom: '1px solid var(--ps-border-divider)' }}>
      <div
        onClick={() => setOpen(!open)}
        style={{
          height: 26, display: 'flex', alignItems: 'center',
          gap: 6, padding: '0 10px',
          background: 'var(--ps-bg-panel-header)',
          color: 'var(--ps-text-primary)',
          fontSize: 11, fontWeight: 600, userSelect: 'none',
          cursor: 'pointer',
          borderBottom: open ? '1px solid var(--ps-border)' : 'none',
        }}
      >
        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        {icon}
        <span>{title}</span>
        <span style={{ marginLeft: 'auto' }} onClick={e => e.stopPropagation()}>{right}</span>
      </div>
      {open && (
        <div style={{ padding: '8px 10px', color: 'var(--ps-text-primary)' }}>
          {children}
        </div>
      )}
    </div>
  );
}
