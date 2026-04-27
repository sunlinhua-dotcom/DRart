'use client';

import { useState, useCallback } from 'react';
import { Check, Download, Loader2, Package } from 'lucide-react';
import { PLATFORM_PRESETS, type SizePreset } from '@/lib/constants';
import { generateImageAction } from '@/app/actions/generate';
import { recordUsage, buildProjectContext } from '@/app/actions/db-actions';

interface Props {
  projectId: number;
  sourceImage: string | null;
}

interface BatchResult {
  preset: SizePreset;
  imageData: string | null;
  success: boolean;
  error?: string;
}

export default function BatchWorkstation({ projectId, sourceImage }: Props) {
  const [selectedPresets, setSelectedPresets] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, currentName: '' });
  const [results, setResults] = useState<BatchResult[]>([]);

  const togglePreset = useCallback((name: string) => {
    setSelectedPresets(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const selectCategory = useCallback((category: 'social' | 'ecommerce' | 'print') => {
    const presets = PLATFORM_PRESETS.filter(p => p.category === category);
    setSelectedPresets(prev => {
      const next = new Set(prev);
      const allSelected = presets.every(p => next.has(p.name));
      for (const p of presets) {
        if (allSelected) next.delete(p.name);
        else next.add(p.name);
      }
      return next;
    });
  }, []);

  // 开始批量生成
  const handleBatchGenerate = useCallback(async () => {
    if (!sourceImage || selectedPresets.size === 0) return;

    const presets = PLATFORM_PRESETS.filter(p => selectedPresets.has(p.name));
    setGenerating(true);
    setProgress({ current: 0, total: presets.length, currentName: '' });
    setResults([]);

    const accum: BatchResult[] = [];

    // 串行生成（避免同时打多个 image API 触发限流）
    for (let i = 0; i < presets.length; i++) {
      const preset = presets[i];
      setProgress({ current: i + 1, total: presets.length, currentName: preset.name });
      try {
        const projectCtx = await buildProjectContext(projectId);
        const promptParts = [
          `请基于参考图为「${preset.platform} · ${preset.name}」延展一张 ${preset.ratio} 比例的版本。`,
          '保留主体识别度、品牌色和核心文字；按目标尺寸重新构图，必要时裁切或扩展画面。',
          projectCtx ? `\n[项目上下文]\n${projectCtx}` : '',
        ].filter(Boolean).join('\n');

        const resp = await generateImageAction({
          prompt: promptParts,
          referenceImages: [sourceImage],
          aspectRatio: preset.ratio,
        });

        const r: BatchResult = {
          preset,
          imageData: resp.success ? resp.imageData ?? null : null,
          success: !!resp.success && !!resp.imageData,
          error: resp.error,
        };
        accum.push(r);
        setResults([...accum]);

        if (r.success && r.imageData) {
          await recordUsage(projectId, 'generate', preset.ratio).catch(() => {});
        }
      } catch (err) {
        accum.push({
          preset,
          imageData: null,
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
        setResults([...accum]);
      }
    }

    setProgress({ current: 0, total: 0, currentName: '' });
    setGenerating(false);
  }, [sourceImage, selectedPresets, projectId]);

  // 全部下载（错峰 300ms 触发，避免浏览器拦截多文件）
  const handleDownloadAll = useCallback(() => {
    const okResults = results.filter(r => r.success && r.imageData);
    okResults.forEach((r, i) => {
      setTimeout(() => {
        const link = document.createElement('a');
        link.href = r.imageData!;
        link.download = `superart-${r.preset.platform}-${r.preset.ratio.replace(':', 'x')}.png`;
        link.click();
      }, i * 300);
    });
  }, [results]);

  const categories = [
    { key: 'social' as const, label: '📱 社交媒体', color: '#6366f1' },
    { key: 'ecommerce' as const, label: '🛒 电商平台', color: '#f59e0b' },
    { key: 'print' as const, label: '🖨️ 线下物料', color: '#10b981' },
  ];

  return (
    <div style={{ padding: 0, color: 'var(--ps-text-primary)' }}>
      {!sourceImage && (
        <div style={{
          padding: '20px 12px', textAlign: 'center',
          background: 'var(--ps-bg-panel-alt)',
          borderRadius: 4, color: 'var(--ps-text-muted)',
          fontSize: 11, border: '1px dashed var(--ps-border-soft)',
        }}>
          <Package size={20} style={{ margin: '0 auto 6px', opacity: 0.5 }} />
          <p style={{ color: 'var(--ps-text-secondary)' }}>请先在画布上生成主视觉</p>
          <p style={{ fontSize: 10, opacity: 0.7, marginTop: 4 }}>批量延展需要一张源图作为基础</p>
        </div>
      )}

      {sourceImage && (
        <>
          <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
            {categories.map(cat => (
              <button
                key={cat.key}
                onClick={() => selectCategory(cat.key)}
                style={{
                  flex: 1, padding: '5px 6px',
                  fontSize: 10, borderRadius: 3, cursor: 'pointer',
                  background: 'var(--ps-bg-panel-alt)',
                  border: '1px solid var(--ps-border-soft)',
                  color: 'var(--ps-text-primary)',
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, marginBottom: 10 }}>
            {PLATFORM_PRESETS.map(preset => {
              const isSelected = selectedPresets.has(preset.name);
              const result = results.find(r => r.preset.name === preset.name);
              return (
                <button
                  key={preset.name}
                  onClick={() => !generating && togglePreset(preset.name)}
                  disabled={generating}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    padding: '5px 7px', borderRadius: 3, cursor: 'pointer',
                    background: isSelected ? 'var(--ps-accent-soft)' : 'var(--ps-bg-panel-alt)',
                    border: `1px solid ${isSelected ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
                    fontSize: 10, textAlign: 'left',
                    color: 'var(--ps-text-primary)',
                    opacity: generating ? 0.7 : 1,
                  }}
                >
                  <span style={{
                    width: 12, height: 12, borderRadius: 2,
                    border: `1.5px solid ${isSelected ? 'var(--ps-accent)' : 'var(--ps-text-muted)'}`,
                    background: isSelected ? 'var(--ps-accent)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {isSelected && <Check size={8} color="#fff" />}
                  </span>
                  <span style={{ flex: 1 }}>{preset.name}</span>
                  <span style={{ fontSize: 9, color: 'var(--ps-text-muted)' }}>{preset.ratio}</span>
                  {result && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: result.success ? 'var(--ps-success)' : 'var(--ps-danger)' }}>
                      {result.success ? '✓' : '✗'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={handleBatchGenerate}
            disabled={generating || selectedPresets.size === 0}
            style={{
              width: '100%', padding: '7px 10px',
              background: generating || selectedPresets.size === 0 ? 'var(--ps-bg-panel-header)' : 'var(--ps-accent)',
              color: generating || selectedPresets.size === 0 ? 'var(--ps-text-disabled)' : '#fff',
              border: 'none', borderRadius: 3,
              fontSize: 11, fontWeight: 600,
              cursor: generating || selectedPresets.size === 0 ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            {generating ? (
              <>
                <Loader2 size={12} className="anim-spin" />
                {progress.currentName} ({progress.current}/{progress.total})
              </>
            ) : (
              <>开始批量生成 ({selectedPresets.size})</>
            )}
          </button>

          {results.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--ps-text-secondary)' }}>
                  生成结果 ({results.filter(r => r.success).length}/{results.length})
                </span>
                <button
                  onClick={handleDownloadAll}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 3,
                    padding: '3px 8px', borderRadius: 3,
                    background: 'var(--ps-success)', color: '#fff', border: 'none',
                    fontSize: 10, cursor: 'pointer',
                  }}
                >
                  <Download size={11} /> 全部下载
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 6 }}>
                {results.filter(r => r.success && r.imageData).map(r => (
                  <div key={r.preset.name} style={{
                    borderRadius: 3, overflow: 'hidden',
                    border: '1px solid var(--ps-border-soft)',
                    background: 'var(--ps-bg-panel-alt)',
                  }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.imageData!} alt={r.preset.name} style={{ width: '100%', display: 'block' }} />
                    <div style={{ padding: '3px 5px', fontSize: 9, color: 'var(--ps-text-muted)', textAlign: 'center' }}>
                      {r.preset.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}