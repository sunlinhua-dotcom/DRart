'use client';

// BrandValidator — 把当前画布快照拍给 LITE 模型,跟项目的「品牌 DNA」(tone.md) 对照,
// 输出「符合 / 不符合」+ 理由。
//
// 用法:在右侧「品牌」tab 里嵌入,接收 projectId,自动读取项目当前 canvasImage。

import { useState, useCallback } from 'react';
import { Sparkles, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getProjectToneMd } from '@/app/actions/db-actions';
import { validateBrandAction } from '@/app/actions/brand-analyze';

interface Props {
  projectId: number;
}

interface ValidationResult {
  passed: boolean;
  score: number;        // 0-100
  reasons: string[];    // 不符合的原因列表
  suggestions: string[];// 改进建议
}

export default function BrandValidator({ projectId }: Props) {
  const canvasImage = useAppStore(s => s.canvasImage);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [error, setError] = useState<string>('');

  const validate = useCallback(async () => {
    if (!canvasImage) {
      setError('画布上没有图,先生成或上传一张。');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const toneMd = await getProjectToneMd(projectId).catch(() => '');
      if (!toneMd) {
        setError('该项目还没有品牌 DNA。先在「品牌」tab 里填写 / 用 AI 生成。');
        setLoading(false);
        return;
      }
      const data = await validateBrandAction(canvasImage, toneMd);
      if (!data.success) throw new Error(data.error || '校验失败');
      setResult({
        passed: !!data.passed,
        score: data.score ?? 0,
        reasons: data.reasons ?? [],
        suggestions: data.suggestions ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '校验出错');
    } finally {
      setLoading(false);
    }
  }, [canvasImage, projectId]);

  return (
    <div style={{ padding: 8, color: 'var(--ps-text-primary)', fontSize: 12 }}>
      <button
        onClick={validate}
        disabled={loading || !canvasImage}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          width: '100%', padding: '8px 10px', borderRadius: 4,
          background: !canvasImage ? 'var(--ps-bg-panel-header)' : 'var(--ps-accent)',
          color: !canvasImage ? 'var(--ps-text-disabled)' : '#fff',
          border: 'none', cursor: canvasImage && !loading ? 'pointer' : 'not-allowed',
          fontSize: 12, fontWeight: 600,
        }}
      >
        {loading ? <Loader2 size={13} className="anim-spin" /> : <Sparkles size={13} />}
        {loading ? '正在校验…' : '检查当前画面是否符合品牌'}
      </button>

      {error && (
        <div style={{
          marginTop: 8, padding: '6px 10px', borderRadius: 3,
          background: 'rgba(227, 72, 80, 0.12)',
          border: '1px solid var(--ps-danger)',
          color: 'var(--ps-danger)', fontSize: 11,
        }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 10px', borderRadius: 4,
            background: result.passed ? 'rgba(38, 166, 91, 0.12)' : 'rgba(245, 166, 35, 0.12)',
            border: `1px solid ${result.passed ? 'var(--ps-success, #26a65b)' : 'var(--ps-warning)'}`,
          }}>
            {result.passed ? <CheckCircle2 size={14} color="var(--ps-success, #26a65b)" /> : <AlertTriangle size={14} color="var(--ps-warning)" />}
            <span style={{ fontWeight: 600 }}>
              {result.passed ? '符合品牌' : '部分不符'}
            </span>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ps-text-secondary)' }}>
              得分 {result.score}/100
            </span>
          </div>

          {result.reasons.length > 0 && (
            <div>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--ps-text-muted)', marginBottom: 4, textTransform: 'uppercase' }}>
                偏差原因
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, lineHeight: 1.6 }}>
                {result.reasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}

          {result.suggestions.length > 0 && (
            <div>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--ps-text-muted)', marginBottom: 4, textTransform: 'uppercase' }}>
                改进建议
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, lineHeight: 1.6 }}>
                {result.suggestions.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
