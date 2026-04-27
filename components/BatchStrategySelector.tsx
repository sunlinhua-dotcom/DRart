'use client';

// ============================================
// BatchStrategySelector (M3.2)
// 任何"批量出 N 图"场景调用前弹此组件
// 显示:独立 vs 网格 + 实时成本预估 + Batch API 选项
// ============================================

import { useMemo, useState, useEffect, useRef } from 'react';
import { planBatch, type BatchPlan, type BatchMode } from '@/lib/batch-strategy';

export interface BatchStrategySelectorProps {
  /** 要生成的图片数 */
  count: number;
  /** 用户余额(用来显示扣费后剩余) */
  creditsBalance?: number;
  /** 模型 key,影响成本估算 */
  modelKey?: string;
  /** 取消回调 */
  onCancel: () => void;
  /** 用户点"开始生成"后回调 plan,调用方按 plan 实际去跑 */
  onConfirm: (plan: BatchPlan) => void;
  /** 默认模式建议(由调用方场景决定),'auto' 让组件按规则推荐 */
  defaultMode?: BatchMode;
  /** 业务标题(如"多视图"/ "Mark 重绘") */
  title?: string;
}

export default function BatchStrategySelector({
  count,
  creditsBalance,
  modelKey = 'gemini-image',
  onCancel,
  onConfirm,
  defaultMode = 'auto',
  title = '批量生成策略',
}: BatchStrategySelectorProps) {
  const [mode, setMode] = useState<'independent' | 'grid' | 'balanced'>(() => {
    // P2-3: 优先用上次记住的偏好(24h 内有效),否则按 planBatch 推荐
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem('superart_batchMode');
        if (stored) {
          const parsed = JSON.parse(stored) as { mode: 'independent' | 'grid' | 'balanced'; ts: number };
          if (parsed && Date.now() - parsed.ts < 24 * 3600_000) {
            return parsed.mode;
          }
        }
      } catch { /* ignore */ }
    }
    const initial = planBatch({ count, mode: defaultMode, modelKey });
    return initial.mode;
  });
  // 切换模式时持久化偏好
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem('superart_batchMode', JSON.stringify({ mode, ts: Date.now() })); } catch { /* ignore */ }
  }, [mode]);
  const [useBatchApi, setUseBatchApi] = useState(false);

  // 重新计算三种模式下的 plan
  const indep = useMemo(() => planBatch({ count, mode: 'independent', useBatchApi, modelKey }), [count, useBatchApi, modelKey]);
  const grid = useMemo(() => planBatch({ count, mode: 'grid', useBatchApi, modelKey }), [count, useBatchApi, modelKey]);
  const balanced = useMemo(() => planBatch({ count, mode: 'balanced', useBatchApi, modelKey }), [count, useBatchApi, modelKey]);
  const showBalanced = count >= 4;  // 平衡模式只对 4+ 张有意义

  const current = mode === 'independent' ? indep : mode === 'balanced' ? balanced : grid;
  const savePercent = useMemo(() => {
    if (indep.estimatedCredits === 0) return 0;
    return Math.round((1 - grid.estimatedCredits / indep.estimatedCredits) * 100);
  }, [indep, grid]);
  const balancedSavePercent = useMemo(() => {
    if (indep.estimatedCredits === 0 || !showBalanced) return 0;
    return Math.round((1 - balanced.estimatedCredits / indep.estimatedCredits) * 100);
  }, [indep, balanced, showBalanced]);

  // count 变化时同步 mode 推荐 — 但只在用户没有显式偏好(localStorage 无记录)时才覆盖
  // 否则会把 localStorage 恢复的偏好立刻冲掉,P2-3 记忆失效
  const userTouchedRef = useRef(false);
  useEffect(() => {
    if (userTouchedRef.current) return;
    const auto = planBatch({ count, mode: defaultMode, modelKey });
    setMode(auto.mode);
  }, [count, defaultMode, modelKey]);

  // ESC 关闭弹层
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const handleConfirm = () => {
    const plan = planBatch({ count, mode, useBatchApi, modelKey });
    onConfirm(plan);
  };
  // 用户点击切换模式时标记 touched,后续 count/defaultMode 变化不再覆盖
  const userPickMode = (m: 'independent' | 'grid' | 'balanced') => {
    userTouchedRef.current = true;
    setMode(m);
  };

  return (
    <div role="dialog" aria-modal="true" style={overlayStyle}>
      <div style={dialogStyle}>
        <header style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--ps-text-primary)', margin: 0 }}>
            {title}
          </h3>
          <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)', margin: '4px 0 0' }}>
            你要生成 <strong style={{ color: 'var(--ps-text-primary)' }}>{count}</strong> 张图,选择策略:
          </p>
        </header>

        <ModeOption
          selected={mode === 'independent'}
          onSelect={() => userPickMode('independent')}
          icon="🎯"
          title="单张出"
          subtitle={`每张独立调用 AI,出图 1024×1024 高清,质量最佳`}
          callsLabel={`${indep.totalCalls}× API`}
          credits={indep.estimatedCredits}
          duration={indep.estimatedDurationMs}
          warnings={indep.warnings}
        />

        {showBalanced && (
          <ModeOption
            selected={mode === 'balanced'}
            onSelect={() => userPickMode('balanced')}
            icon="⚖️"
            title={`平衡模式 (${balanced.chunks}× 1×3 横排)`}
            subtitle={
              balanced.layout
                ? `分 ${balanced.chunks} 次每次出 1×3 横排,单张 ~${balanced.layout.cellSize.w}×${balanced.layout.cellSize.h}(比省词元清晰 4 倍)`
                : `分 ${balanced.chunks} 次,每次 1×3 横排`
            }
            callsLabel={`${balanced.totalCalls}× API`}
            credits={balanced.estimatedCredits}
            duration={balanced.estimatedDurationMs}
            recommended={count >= 6}
            savePercent={balancedSavePercent > 0 ? balancedSavePercent : undefined}
            warnings={balanced.warnings}
          />
        )}

        <ModeOption
          selected={mode === 'grid'}
          onSelect={() => userPickMode('grid')}
          icon="💰"
          title={`省词元 ${grid.layout?.rows}×${grid.layout?.cols}`}
          subtitle={
            grid.layout
              ? `一次调用拼大图再裁切,单张 ${grid.layout.cellSize.w}×${grid.layout.cellSize.h}(分辨率随格数下降)`
              : '一次调用拼大图再裁切'
          }
          callsLabel={`1× API`}
          credits={grid.estimatedCredits}
          duration={grid.estimatedDurationMs}
          recommended={savePercent > 0 && !showBalanced}
          savePercent={savePercent > 0 ? savePercent : undefined}
          warnings={grid.warnings}
        />

        <label style={batchApiStyle}>
          <input
            type="checkbox"
            checked={useBatchApi}
            onChange={(e) => setUseBatchApi(e.target.checked)}
          />
          <span style={{ marginLeft: 6, color: 'var(--ps-text-primary)' }}>
            走 Batch API(再省 50%,但等 ~30min)
          </span>
        </label>

        {creditsBalance !== undefined && (
          <div style={{
            marginTop: 12,
            padding: '8px 10px',
            background: 'var(--ps-bg-app)',
            border: '1px solid var(--ps-border-soft)',
            borderRadius: 4,
            fontSize: 11,
            color: 'var(--ps-text-secondary)',
          }}>
            余额 {creditsBalance.toFixed(3)} → 此次扣费 {current.estimatedCredits.toFixed(3)} → 剩余 {(creditsBalance - current.estimatedCredits).toFixed(3)}
          </div>
        )}

        <footer style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onCancel} style={btnGhost}>取消</button>
          <button onClick={handleConfirm} style={btnPrimary}>开始生成</button>
        </footer>
      </div>
    </div>
  );
}

// ─── 子组件 ─────────────────────────────────────

interface ModeOptionProps {
  selected: boolean;
  onSelect: () => void;
  icon: string;
  title: string;
  subtitle: string;
  callsLabel: string;
  credits: number;
  duration: number;
  recommended?: boolean;
  savePercent?: number;
  warnings?: string[];
}

function ModeOption(p: ModeOptionProps) {
  return (
    <button
      type="button"
      onClick={p.onSelect}
      style={{
        display: 'block',
        width: '100%',
        textAlign: 'left',
        padding: '10px 12px',
        marginBottom: 8,
        borderRadius: 4,
        background: p.selected ? 'rgba(38,128,235,0.10)' : 'var(--ps-bg-app)',
        border: `1px solid ${p.selected ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
        cursor: 'pointer',
        color: 'var(--ps-text-primary)',
        fontFamily: 'var(--font-sans), system-ui',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 16 }}>{p.icon}</span>
        <strong style={{ fontSize: 13 }}>{p.title}</strong>
        {p.recommended && (
          <span style={pillStyle}>推荐</span>
        )}
      </div>
      <div style={{ fontSize: 11, color: 'var(--ps-text-secondary)', marginBottom: 6 }}>
        {p.subtitle}
      </div>
      <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--ps-text-secondary)' }}>
        <span>调用 <strong style={{ color: 'var(--ps-text-primary)' }}>{p.callsLabel}</strong></span>
        <span>成本 <strong style={{ color: 'var(--ps-accent)' }}>{p.credits.toFixed(3)} credits</strong></span>
        <span>耗时 ~{Math.round(p.duration / 1000)}s</span>
        {p.savePercent !== undefined && (
          <span style={{ color: '#7BD89A', fontWeight: 600 }}>省 {p.savePercent}%</span>
        )}
      </div>
      {p.warnings && p.warnings.length > 0 && (
        <div style={{
          marginTop: 6, fontSize: 10, color: '#F5A623',
          background: 'rgba(245,166,35,0.08)',
          padding: '4px 6px', borderRadius: 3,
        }}>
          ⚠️ {p.warnings[0]}
        </div>
      )}
    </button>
  );
}

// ─── 样式 ──────────────────────────────────────

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
};

const dialogStyle: React.CSSProperties = {
  background: 'var(--ps-bg-panel)',
  border: '1px solid var(--ps-border)',
  borderRadius: 6,
  padding: 18,
  width: 520,
  maxWidth: 'calc(100vw - 32px)',
  boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
  fontFamily: 'var(--font-sans), system-ui',
};

const pillStyle: React.CSSProperties = {
  fontSize: 9,
  padding: '1px 6px',
  borderRadius: 8,
  background: 'var(--ps-accent)',
  color: '#fff',
  letterSpacing: 1,
};

const batchApiStyle: React.CSSProperties = {
  fontSize: 11,
  color: 'var(--ps-text-secondary)',
  display: 'flex',
  alignItems: 'center',
  marginTop: 4,
};

const btnGhost: React.CSSProperties = {
  padding: '7px 14px',
  borderRadius: 3,
  border: '1px solid var(--ps-border-soft)',
  background: 'transparent',
  color: 'var(--ps-text-primary)',
  fontSize: 12,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const btnPrimary: React.CSSProperties = {
  padding: '7px 16px',
  borderRadius: 3,
  border: '1px solid var(--ps-accent)',
  background: 'var(--ps-accent)',
  color: '#fff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};
