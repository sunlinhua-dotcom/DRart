'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  CATEGORY_CONFIGS,
  getCategoryByLabel,
  getDefaultSize,
  getDefaultStyle,
  type CategoryKey,
  type SizeOption,
  type PromptStyle,
} from '@/lib/category-presets';

interface QuickTagsProps {
  onSelect: (tag: string) => void;
  selected: string | null;
  onPresetChange?: (preset: {
    aspectRatio: string;
    imageSize?: string;
    stylePrefix: string;
    categoryKey: CategoryKey;
    sizeLabel: string;
    styleLabel: string;
  }) => void;
  theme?: 'light' | 'dark';
}

/**
 * QuickTags — 品类快捷标签 + 尺寸/风格选择器
 *
 * 选中品类后，下方展开对应的尺寸矩阵和提示词风格选择
 */
export default function QuickTags({ onSelect, selected, onPresetChange, theme = 'light' }: QuickTagsProps) {
  const dark = theme === 'dark';
  const [selectedSize, setSelectedSize] = useState<SizeOption | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<PromptStyle | null>(null);
  const [expanded, setExpanded] = useState(false);
  const prevCategoryKey = useRef<string | null>(null);

  const currentCategory = selected ? getCategoryByLabel(selected) : null;
  const currentKey = currentCategory?.key || null;

  // 品类切换时在事件流内直接初始化默认值（避免 useEffect + setState 级联）
  if (currentKey !== prevCategoryKey.current) {
    prevCategoryKey.current = currentKey;
    if (currentCategory) {
      const defSize = getDefaultSize(currentCategory.key) || null;
      const defStyle = getDefaultStyle(currentCategory.key) || null;
      // 直接在渲染阶段 bail-out 式更新（React 支持在 render 中有条件 setState）
      // 只在 key 真正改变时执行
      if (defSize !== selectedSize) setSelectedSize(defSize);
      if (defStyle !== selectedStyle) setSelectedStyle(defStyle);
      if (!expanded) setExpanded(true);
    } else {
      if (selectedSize) setSelectedSize(null);
      if (selectedStyle) setSelectedStyle(null);
      if (expanded) setExpanded(false);
    }
  }

  // 通知父组件
  const onPresetChangeRef = useRef(onPresetChange);
  useEffect(() => {
    onPresetChangeRef.current = onPresetChange;
  });

  useEffect(() => {
    if (currentCategory && selectedSize && selectedStyle && onPresetChangeRef.current) {
      onPresetChangeRef.current({
        aspectRatio: selectedSize.aspectRatio,
        imageSize: selectedSize.imageSize,
        stylePrefix: selectedStyle.prefix,
        categoryKey: currentCategory.key,
        sizeLabel: selectedSize.label,
        styleLabel: selectedStyle.label,
      });
    }
  }, [selectedSize, selectedStyle, currentCategory]);

  const handleSizeSelect = useCallback((size: SizeOption) => {
    setSelectedSize(size);
  }, []);

  const handleStyleSelect = useCallback((style: PromptStyle) => {
    setSelectedStyle(style);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* 品类标签行 */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: dark ? 'flex-start' : 'center' }}>
        {CATEGORY_CONFIGS.map((cat) => {
          const active = selected === cat.label;
          const bg = dark
            ? (active ? 'var(--ps-accent-soft)' : 'var(--ps-bg-panel-alt)')
            : (active ? 'rgba(6, 182, 212, 0.08)' : '#fff');
          const border = dark
            ? (active ? '1.5px solid var(--ps-accent)' : '1px solid var(--ps-border-soft)')
            : (active ? '1.5px solid #06b6d4' : '1px solid #e4e4e7');
          const color = dark
            ? (active ? 'var(--ps-accent)' : 'var(--ps-text-secondary)')
            : (active ? '#0891b2' : '#52525b');
          return (
            <button
              key={cat.key}
              onClick={() => onSelect(active ? '' : cat.label)}
              style={{
                padding: dark ? '4px 10px' : '6px 14px',
                borderRadius: dark ? 4 : 999,
                border, background: bg, color,
                fontSize: dark ? 11 : 13,
                fontWeight: active ? 600 : 500,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 5,
                transition: 'all 0.15s',
                whiteSpace: 'nowrap',
              }}
            >
              <span>{cat.emoji}</span>
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* 展开面板：尺寸 + 风格 */}
      {expanded && currentCategory && (
        <div style={{
          background: dark ? 'var(--ps-bg-panel-alt)' : '#f8fafc',
          borderRadius: dark ? 4 : 12,
          border: dark ? '1px solid var(--ps-border-soft)' : '1px solid #e2e8f0',
          padding: dark ? '8px 10px' : '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          animation: 'fadeSlideDown 0.2s ease',
        }}>
          {/* 尺寸选择 */}
          <div>
            <div style={{
              fontSize: 10, fontWeight: 600,
              color: dark ? 'var(--ps-text-muted)' : '#94a3b8',
              marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px',
            }}>📐 尺寸</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {currentCategory.sizes.map((size) => {
                const isActive = selectedSize?.label === size.label;
                const bg = dark ? (isActive ? 'var(--ps-accent-soft)' : 'transparent') : (isActive ? 'rgba(139, 92, 246, 0.1)' : 'transparent');
                const br = dark ? (isActive ? '1.5px solid var(--ps-accent)' : '1px solid var(--ps-border-soft)') : (isActive ? '1.5px solid #8b5cf6' : '1px solid #e2e8f0');
                const cl = dark ? (isActive ? 'var(--ps-accent)' : 'var(--ps-text-secondary)') : (isActive ? '#7c3aed' : '#64748b');
                return (
                  <button
                    key={size.label}
                    onClick={() => handleSizeSelect(size)}
                    title={`${size.pixelHint} · ${size.aspectRatio}${size.platform ? ` · ${size.platform}` : ''}`}
                    style={{
                      padding: '3px 8px', borderRadius: dark ? 3 : 6,
                      border: br, background: bg, color: cl,
                      fontSize: 10, fontWeight: isActive ? 600 : 400,
                      cursor: 'pointer', transition: 'all 0.12s',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                  >
                    <span style={{ fontSize: 9, opacity: 0.6 }}>{size.aspectRatio}</span>
                    {size.label}
                  </button>
                );
              })}
            </div>
            {selectedSize && (
              <div style={{
                fontSize: 9,
                color: dark ? 'var(--ps-text-muted)' : '#94a3b8',
                marginTop: 4,
              }}>
                参考: {selectedSize.pixelHint}
                {selectedSize.platform && ` · ${selectedSize.platform}`}
                {selectedSize.imageSize && ` · ${selectedSize.imageSize}`}
              </div>
            )}
          </div>

          {/* 风格选择 */}
          <div>
            <div style={{
              fontSize: 10, fontWeight: 600,
              color: dark ? 'var(--ps-text-muted)' : '#94a3b8',
              marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px',
            }}>🎭 风格</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {currentCategory.styles.map((style) => {
                const isActive = selectedStyle?.key === style.key;
                const bg = dark ? (isActive ? 'var(--ps-accent-soft)' : 'transparent') : (isActive ? 'rgba(245, 158, 11, 0.1)' : 'transparent');
                const br = dark ? (isActive ? '1.5px solid var(--ps-accent)' : '1px solid var(--ps-border-soft)') : (isActive ? '1.5px solid #f59e0b' : '1px solid #e2e8f0');
                const cl = dark ? (isActive ? 'var(--ps-accent)' : 'var(--ps-text-secondary)') : (isActive ? '#d97706' : '#64748b');
                return (
                  <button
                    key={style.key}
                    onClick={() => handleStyleSelect(style)}
                    title={style.prefix || '不添加风格前缀'}
                    style={{
                      padding: '3px 8px', borderRadius: dark ? 3 : 6,
                      border: br, background: bg, color: cl,
                      fontSize: 10, fontWeight: isActive ? 600 : 400,
                      cursor: 'pointer', transition: 'all 0.12s',
                    }}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 动画 keyframe */}
      <style>{`
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}