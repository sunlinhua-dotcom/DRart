'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, Sparkles, RotateCcw, Check, Loader2, Edit3, X } from 'lucide-react';
import { getProjectToneMd, updateProjectToneMd } from '@/app/actions/db-actions';
import { analyzeBrandAction } from '@/app/actions/brand-analyze';

interface Props {
  projectId: number;
}

export default function BrandDNAEditor({ projectId }: Props) {
  const [brandName, setBrandName] = useState('');
  const [toneMd, setToneMd] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [saved, setSaved] = useState(false);

  // 加载已有调性文档
  useEffect(() => {
    getProjectToneMd(projectId).then((md) => {
      setToneMd(md);
    });
  }, [projectId]);

  // 联网分析品牌
  const handleAnalyze = useCallback(async () => {
    if (!brandName.trim()) return;
    setAnalyzing(true);
    setError('');

    const result = await analyzeBrandAction(brandName.trim());

    if (result.success && result.brandDNA) {
      setToneMd(result.brandDNA);
      await updateProjectToneMd(projectId, result.brandDNA);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else {
      setError(result.error || '分析失败');
    }

    setAnalyzing(false);
  }, [brandName, projectId]);

  // 手动编辑保存
  const handleSaveEdit = useCallback(async () => {
    setToneMd(editDraft);
    await updateProjectToneMd(projectId, editDraft);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [editDraft, projectId]);

  // 清除品牌 DNA
  const handleClear = useCallback(async () => {
    setToneMd('');
    await updateProjectToneMd(projectId, '');
  }, [projectId]);

  return (
    <div style={{ padding: '12px 0' }}>
      {/* 标题 */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 12px 10px',
        borderBottom: '1px solid #f4f4f5',
      }}>
        <span style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: '#18181b' }}>
          🧬 品牌 DNA
        </span>
        {toneMd && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              onClick={() => { setEditDraft(toneMd); setEditing(true); }}
              style={{
                background: 'none', border: '1px solid #e5e7eb',
                borderRadius: 4, padding: '2px 6px',
                fontSize: 10, cursor: 'pointer', color: '#71717a',
                display: 'flex', alignItems: 'center', gap: 3,
              }}
            >
              <Edit3 size={10} /> 编辑
            </button>
            <button
              onClick={handleClear}
              style={{
                background: 'none', border: '1px solid #fecaca',
                borderRadius: 4, padding: '2px 6px',
                fontSize: 10, cursor: 'pointer', color: '#dc2626',
                display: 'flex', alignItems: 'center', gap: 3,
              }}
            >
              <RotateCcw size={10} /> 清除
            </button>
          </div>
        )}
      </div>

      {/* 品牌搜索输入 */}
      {!toneMd && !editing && (
        <div style={{ padding: '14px 12px' }}>
          <p style={{ fontSize: 12, color: '#a1a1aa', marginBottom: 10, lineHeight: 1.5 }}>
            输入品牌名称，AI 将联网搜索并自动生成品牌调性文档，注入到所有创作指令中。
          </p>
          <div style={{
            display: 'flex', gap: 6,
          }}>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
              placeholder="输入品牌名称，如：可口可乐、Apple、Nike..."
              disabled={analyzing}
              style={{
                flex: 1, padding: '8px 12px',
                border: '1px solid #e5e7eb', borderRadius: 8,
                fontSize: 13, outline: 'none',
                background: analyzing ? '#fafafa' : '#fff',
              }}
            />
            <button
              onClick={handleAnalyze}
              disabled={analyzing || !brandName.trim()}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '8px 14px',
                background: analyzing ? '#a5b4fc' : '#6366f1',
                color: '#fff', border: 'none', borderRadius: 8,
                fontSize: 12, fontWeight: 600, cursor: analyzing ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {analyzing ? (
                <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> 分析中...</>
              ) : (
                <><Search size={13} /> 智能分析</>
              )}
            </button>
          </div>
          {error && (
            <p style={{ fontSize: 11, color: '#dc2626', marginTop: 8 }}>{error}</p>
          )}
        </div>
      )}

      {/* 编辑模式 */}
      {editing && (
        <div style={{ padding: '12px' }}>
          <textarea
            value={editDraft}
            onChange={(e) => setEditDraft(e.target.value)}
            style={{
              width: '100%', height: 200,
              padding: '10px 12px', border: '1px solid #e5e7eb',
              borderRadius: 8, fontSize: 12, fontFamily: 'monospace',
              lineHeight: 1.6, resize: 'vertical', outline: 'none',
            }}
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 8, justifyContent: 'flex-end' }}>
            <button
              onClick={() => setEditing(false)}
              style={{
                padding: '6px 12px', background: 'none',
                border: '1px solid #e5e7eb', borderRadius: 6,
                fontSize: 12, cursor: 'pointer', color: '#71717a',
                display: 'flex', alignItems: 'center', gap: 4,
              }}
            >
              <X size={12} /> 取消
            </button>
            <button
              onClick={handleSaveEdit}
              style={{
                padding: '6px 12px', background: '#6366f1',
                color: '#fff', border: 'none', borderRadius: 6,
                fontSize: 12, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 4,
              }}
            >
              <Check size={12} /> 保存
            </button>
          </div>
        </div>
      )}

      {/* 品牌 DNA 展示 */}
      {toneMd && !editing && (
        <div style={{ padding: '12px' }}>
          {saved && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 4,
              padding: '6px 10px', marginBottom: 8,
              background: '#f0fdf4', border: '1px solid #bbf7d0',
              borderRadius: 6, fontSize: 11, color: '#16a34a',
            }}>
              <Check size={12} /> 品牌 DNA 已保存，后续所有创作将自动注入品牌调性
            </div>
          )}
          <div style={{
            padding: '10px 12px',
            background: '#fafafa', borderRadius: 8,
            border: '1px solid #f0f0f0',
            fontSize: 12, lineHeight: 1.7, color: '#3f3f46',
            maxHeight: 280, overflowY: 'auto',
            whiteSpace: 'pre-wrap',
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              marginBottom: 8, paddingBottom: 6,
              borderBottom: '1px solid #e5e7eb',
              fontSize: 11, color: '#6366f1', fontWeight: 600,
            }}>
              <Sparkles size={12} />
              AI 生成的品牌调性文档 — 自动注入所有创作指令
            </div>
            {toneMd.split('\n').map((line, i) => {
              // 简单的 Markdown 渲染
              if (line.startsWith('# ')) {
                return <div key={i} style={{ fontSize: 15, fontWeight: 700, margin: '8px 0 4px', color: '#18181b' }}>{line.slice(2)}</div>;
              }
              if (line.startsWith('## ')) {
                return <div key={i} style={{ fontSize: 13, fontWeight: 600, margin: '10px 0 4px', color: '#6366f1' }}>{line.slice(3)}</div>;
              }
              if (line.startsWith('- **')) {
                const match = line.match(/^- \*\*(.+?)\*\*:\s*(.*)$/);
                if (match) {
                  return (
                    <div key={i} style={{ paddingLeft: 8, marginBottom: 2 }}>
                      <span style={{ fontWeight: 600 }}>{match[1]}：</span>
                      <span>{match[2]}</span>
                    </div>
                  );
                }
              }
              if (line.startsWith('- ')) {
                return <div key={i} style={{ paddingLeft: 8, marginBottom: 2 }}>• {line.slice(2)}</div>;
              }
              if (line.trim() === '') return <div key={i} style={{ height: 6 }} />;
              return <div key={i}>{line}</div>;
            })}
          </div>

          {/* 重新分析 */}
          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                placeholder="更换品牌..."
                disabled={analyzing}
                style={{
                  flex: 1, padding: '6px 10px',
                  border: '1px solid #e5e7eb', borderRadius: 6,
                  fontSize: 11, outline: 'none',
                }}
              />
              <button
                onClick={handleAnalyze}
                disabled={analyzing || !brandName.trim()}
                style={{
                  padding: '6px 10px',
                  background: analyzing ? '#e5e7eb' : '#f4f4f5',
                  border: '1px solid #e5e7eb', borderRadius: 6,
                  fontSize: 11, cursor: analyzing ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 4,
                  color: '#71717a',
                }}
              >
                {analyzing ? (
                  <><Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} /> 分析中</>
                ) : (
                  <><Search size={11} /> 重新分析</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
