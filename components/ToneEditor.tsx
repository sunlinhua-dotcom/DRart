'use client';

import { useState, useEffect, useCallback } from 'react';
import { FileText, Save, RotateCcw, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { getProjectToneMd, updateProjectToneMd } from '@/app/actions/db-actions';

interface Props {
  projectId: number;
}

const DEFAULT_TONE_TEMPLATE = `# 项目调性

## 品牌定位
<!-- 描述品牌的核心定位和目标受众 -->


## 视觉风格
<!-- 如：极简/复古/未来感/赛博朋克/浮世绘 等 -->


## 色彩偏好
<!-- 如：深蓝主色、金色点缀、暗色系 -->


## 排版规范
<!-- 如：使用无衬线字体、大标题加粗、留白充足 -->


## 情绪关键词
<!-- 如：高端、科技感、温暖、自然 -->


## 禁忌事项
<!-- 如：避免过于花哨、不使用红色 -->

`;

/**
 * ToneEditor — 项目调性 Markdown 编辑器（深色版）
 */
export default function ToneEditor({ projectId }: Props) {
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const md = await getProjectToneMd(projectId);
      if (!cancelled) {
        setContent(md);
        setSavedContent(md);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => { setHasChanges(content !== savedContent); }, [content, savedContent]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    await updateProjectToneMd(projectId, content);
    setSavedContent(content);
    setSaving(false);
  }, [projectId, content]);

  const handleReset = useCallback(() => { setContent(savedContent); }, [savedContent]);
  const handleUseTemplate = useCallback(() => { setContent(DEFAULT_TONE_TEMPLATE); }, []);

  const charCount = content.length;
  const hasContent = content.trim().length > 0;

  return (
    <div style={{
      background: 'var(--ps-bg-panel)',
      borderRadius: 4,
      border: '1px solid var(--ps-border-soft)',
      overflow: 'hidden',
      color: 'var(--ps-text-primary)',
    }}>
      {/* 折叠标题 */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '100%',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '8px 10px',
          border: 'none', background: 'transparent',
          cursor: 'pointer',
          color: 'var(--ps-text-primary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 22, height: 22, borderRadius: 3,
            background: hasContent ? 'rgba(245,166,35,0.2)' : 'var(--ps-bg-panel-alt)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <FileText size={11} color={hasContent ? 'var(--ps-warning)' : 'var(--ps-text-muted)'} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 600 }}>项目调性</span>
          {hasContent && (
            <span style={{
              fontSize: 9, fontWeight: 700,
              padding: '1px 6px', borderRadius: 2,
              background: 'rgba(245,166,35,0.18)', color: 'var(--ps-warning)',
            }}>已配置</span>
          )}
          {hasChanges && (
            <span style={{
              fontSize: 9, fontWeight: 700,
              padding: '1px 6px', borderRadius: 2,
              background: 'rgba(227,72,80,0.18)', color: 'var(--ps-danger)',
            }}>未保存</span>
          )}
        </div>
        {isOpen
          ? <ChevronUp size={13} color="var(--ps-text-muted)" />
          : <ChevronDown size={13} color="var(--ps-text-muted)" />}
      </button>

      {isOpen && (
        <div style={{
          padding: '8px 10px 10px',
          borderTop: '1px solid var(--ps-border-soft)',
        }}>
          <p style={{
            fontSize: 10, color: 'var(--ps-text-muted)',
            lineHeight: 1.5, paddingBottom: 6,
          }}>
            定义此项目的品牌 DNA、视觉风格与创作规范。AI 助手会自动参考此文档。
          </p>

          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="# 品牌定位&#10;高端商务风格&#10;&#10;# 视觉风格&#10;- 极简主义"
            style={{
              width: '100%',
              minHeight: 140, maxHeight: 280,
              padding: '8px 10px',
              borderRadius: 3,
              border: '1px solid var(--ps-border-soft)',
              fontSize: 11,
              lineHeight: 1.7,
              fontFamily: '"SF Mono", "Fira Code", "Monaco", monospace',
              outline: 'none',
              resize: 'vertical',
              background: 'var(--ps-bg-panel-alt)',
              color: 'var(--ps-text-primary)',
            }}
            onFocus={e => { e.currentTarget.style.borderColor = 'var(--ps-accent)'; }}
            onBlur={e => { e.currentTarget.style.borderColor = 'var(--ps-border-soft)'; }}
          />

          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginTop: 8,
          }}>
            <div style={{ display: 'flex', gap: 4 }}>
              {!hasContent && (
                <button
                  onClick={handleUseTemplate}
                  className="ps-btn"
                  data-variant="primary"
                  style={{ height: 22, padding: '0 8px', fontSize: 10 }}
                >
                  <Sparkles size={10} /> 使用模板
                </button>
              )}
              {hasChanges && (
                <button
                  onClick={handleReset}
                  className="ps-btn"
                  style={{ height: 22, padding: '0 8px', fontSize: 10 }}
                >
                  <RotateCcw size={10} /> 撤销
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 9, color: 'var(--ps-text-muted)' }}>{charCount} 字</span>
              <button
                onClick={handleSave}
                disabled={!hasChanges || saving}
                className="ps-btn"
                data-variant={hasChanges && !saving ? 'primary' : undefined}
                style={{ height: 22, padding: '0 10px', fontSize: 10 }}
              >
                <Save size={10} />
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
