'use client';

// ============================================
// PSCreditMeter (M6.2) — 状态栏右下角的 Credits 余额 / 本周用量
// 点击展开浮层显示账单(usage_records 抽样 100 条)
// ============================================

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

interface MeterData {
  balance: number;
  plan: string;
  weekUsedCredits: number;
}

export default function PSCreditMeter() {
  const { status } = useSession();
  const [data, setData] = useState<MeterData | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated') return;
    fetch('/api/me/credits')
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setData(d))
      .catch(() => {});
  }, [status]);

  if (status !== 'authenticated') return null;

  const balance = data?.balance ?? 0;
  const tone: 'ok' | 'warn' | 'danger' = balance < 5 ? 'danger' : balance < 20 ? 'warn' : 'ok';

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          padding: '2px 8px',
          borderRadius: 3,
          border: '1px solid var(--ps-border-soft)',
          background: 'var(--ps-bg-tool)',
          color: tone === 'danger' ? 'var(--ps-danger, #E34850)'
               : tone === 'warn'   ? 'var(--ps-warning, #F5A623)'
               : 'var(--ps-text-primary)',
          fontSize: 10,
          fontWeight: 600,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          fontFamily: 'var(--font-sans), system-ui',
        }}
        title="Credits 余额"
      >
        <span>💰</span>
        <strong>{balance.toFixed(1)}</strong>
        <span style={{ color: 'var(--ps-text-muted)', fontWeight: 400 }}>credits</span>
      </button>

      {open && data && (
        <div style={{
          position: 'absolute',
          bottom: '100%',
          right: 0,
          marginBottom: 6,
          width: 240,
          padding: 12,
          borderRadius: 4,
          background: 'var(--ps-bg-panel)',
          border: '1px solid var(--ps-border)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          fontSize: 11,
          color: 'var(--ps-text-primary)',
          zIndex: 100,
        }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>本月用量</div>
          <Row label="计划" value={data.plan} />
          <Row label="余额" value={`${balance.toFixed(2)} credits`} highlight />
          <Row label="本周累计" value={`${data.weekUsedCredits.toFixed(2)} credits`} />
          <a
            href="/account"
            style={{
              display: 'block', marginTop: 10,
              fontSize: 11,
              color: 'var(--ps-accent)',
              textAlign: 'center',
              textDecoration: 'none',
            }}
          >
            详细账单 →
          </a>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
      <span style={{ color: 'var(--ps-text-secondary)' }}>{label}</span>
      <span style={{ color: highlight ? 'var(--ps-accent)' : 'var(--ps-text-primary)', fontWeight: highlight ? 700 : 400 }}>
        {value}
      </span>
    </div>
  );
}
