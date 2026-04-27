'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, Image as ImageIcon, X, Cpu } from 'lucide-react';
import { fileToBase64 } from '@/lib/api';
import AspectRatioSelector from './AspectRatioSelector';
import { useAppStore } from '@/lib/store';
import { useShallow } from 'zustand/react/shallow';

interface Props {
  onSubmit: (prompt: string, images: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  showRatioSelector?: boolean;
  /** 'light' 原首页用；'dark' PS 壳内用 */
  theme?: 'light' | 'dark';
}

/**
 * PromptInput — 主输入组件
 * v2: 支持 light / dark 双主题（由父传入）
 */
export default function PromptInput({ onSubmit, placeholder, disabled, showRatioSelector = true, theme = 'light' }: Props) {
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { selectedImageModel, setSelectedImageModel } = useAppStore(useShallow(s => ({
    selectedImageModel: s.selectedImageModel,
    setSelectedImageModel: s.setSelectedImageModel,
  })));

  const dark = theme === 'dark';

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 160) + 'px';
    }
  }, [text]);

  const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      if (images.length >= 4) break;
      const b64 = await fileToBase64(f);
      setImages(prev => [...prev, b64]);
    }
    e.target.value = '';
  }, [images.length]);

  const handleSubmit = useCallback(() => {
    if (!text.trim() && images.length === 0) return;
    if (disabled) return;
    onSubmit(text.trim(), images);
    setText('');
    setImages([]);
  }, [text, images, disabled, onSubmit]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  const hasContent = text.trim() || images.length > 0;

  const containerBg = dark ? 'var(--ps-bg-panel-alt)' : '#fff';
  const containerBorder = focused
    ? (dark ? '1.5px solid var(--ps-accent)' : '1.5px solid #6366f1')
    : (dark ? '1px solid var(--ps-border-soft)' : '1px solid #e4e4e7');
  const containerShadow = focused
    ? (dark ? '0 0 0 3px rgba(38,128,235,0.18)' : '0 0 0 3px rgba(99,102,241,0.08), 0 4px 24px rgba(0,0,0,0.06)')
    : (dark ? 'none' : '0 2px 12px rgba(0,0,0,0.04)');
  const textColor = dark ? 'var(--ps-text-primary)' : '#18181b';
  const iconIdleColor = dark ? 'var(--ps-text-muted)' : '#a1a1aa';
  const iconHoverColor = dark ? 'var(--ps-text-primary)' : '#52525b';
  const iconHoverBg = dark ? 'var(--ps-bg-panel-header)' : '#f4f4f5';
  const sendEnabledBg = dark ? 'var(--ps-accent)' : '#18181b';
  const sendEnabledColor = '#fff';
  const sendDisabledBg = dark ? 'var(--ps-bg-panel-header)' : '#f4f4f5';
  const sendDisabledColor = dark ? 'var(--ps-text-disabled)' : '#a1a1aa';

  return (
    <div
      style={{
        width: '100%',
        borderRadius: dark ? 6 : 20,
        border: containerBorder,
        background: containerBg,
        boxShadow: containerShadow,
        transition: 'all 0.2s ease',
      }}
    >
      {/* 图片预览区 */}
      {images.length > 0 && (
        <div style={{ display: 'flex', gap: 8, padding: '10px 12px 0', flexWrap: 'wrap' }}>
          {images.map((img, i) => (
            <div key={i} style={{ position: 'relative', width: 56, height: 56, borderRadius: 4, overflow: 'hidden', border: dark ? '1px solid var(--ps-border-soft)' : 'none' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <button
                onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))}
                style={{
                  position: 'absolute', top: 3, right: 3,
                  width: 16, height: 16, borderRadius: '50%',
                  background: 'rgba(0,0,0,0.65)', border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <X size={9} color="#fff" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 文字输入 */}
      <textarea
        ref={textareaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || '描述你想创作的设计...'}
        disabled={disabled}
        rows={1}
        style={{
          width: '100%',
          padding: dark ? '10px 12px 4px' : '14px 16px 4px',
          fontSize: dark ? 12 : 14,
          lineHeight: 1.6,
          border: 'none', outline: 'none', resize: 'none',
          background: 'transparent',
          color: textColor,
          fontFamily: 'inherit',
        }}
      />

      {/* 工具栏 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: dark ? '4px 6px 6px' : '4px 8px 8px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={disabled}
            style={{
              width: 28, height: 28, borderRadius: 4,
              border: 'none', background: 'transparent', cursor: disabled ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: iconIdleColor, transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => { if (!disabled) { e.currentTarget.style.background = iconHoverBg; e.currentTarget.style.color = iconHoverColor; }}}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = iconIdleColor; }}
            title="上传参考图片"
          >
            <ImageIcon size={14} />
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple onChange={handleFile} style={{ display: 'none' }} />

          {showRatioSelector && <AspectRatioSelector theme={theme} />}

          {/* 模型选择器 */}
          <ModelPicker
            value={selectedImageModel}
            onChange={setSelectedImageModel}
            dark={dark}
          />
        </div>

        <span style={{ flex: 1 }} />

        <button
          onClick={handleSubmit}
          disabled={disabled || !hasContent}
          style={{
            height: 28, padding: '0 12px',
            borderRadius: 4, border: 'none',
            background: hasContent && !disabled ? sendEnabledBg : sendDisabledBg,
            color: hasContent && !disabled ? sendEnabledColor : sendDisabledColor,
            fontSize: 12, fontWeight: 600,
            cursor: disabled ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 5,
            transition: 'all 0.15s',
          }}
        >
          <Send size={12} />
          发送
        </button>
      </div>
    </div>
  );
}

// ─── 模型选择器 ─────────────────────
interface ModelPickerProps {
  value: 'gemini-image' | 'gpt-image-2';
  onChange: (m: 'gemini-image' | 'gpt-image-2') => void;
  dark: boolean;
}

function ModelPicker({ value, onChange, dark }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const models = [
    { key: 'gemini-image' as const, label: 'Gemini', sub: 'Nano Banana 2', tag: '默认 · 支持参考图', accent: '#6366f1' },
    { key: 'gpt-image-2' as const, label: 'GPT-Image-2', sub: 'OpenAI', tag: '高画质 · 仅文生图', accent: '#10b981' },
  ];
  const current = models.find(m => m.key === value)!;

  const triggerBg = dark ? 'var(--ps-bg-panel-alt)' : '#fff';
  const triggerBorder = dark ? '1px solid var(--ps-border-soft)' : '1px solid #e4e4e7';
  const triggerColor = dark ? 'var(--ps-text-primary)' : '#52525b';

  return (
    <div ref={ref} style={{ position: 'relative', zIndex: open ? 110 : 'auto' }}>
      <button
        onClick={() => setOpen(!open)}
        title="切换生图模型"
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          padding: dark ? '3px 8px' : '5px 10px',
          borderRadius: dark ? 4 : 8,
          border: triggerBorder,
          background: open ? (dark ? 'var(--ps-bg-panel-header)' : '#f4f4f5') : triggerBg,
          fontSize: dark ? 11 : 12,
          fontWeight: 600,
          color: triggerColor,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{
          width: 6, height: 6, borderRadius: 999,
          background: current.accent,
          flexShrink: 0,
        }} />
        <Cpu size={11} />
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
          marginTop: 6, minWidth: 240,
          background: dark ? 'var(--ps-bg-panel-header)' : '#fff',
          border: dark ? '1px solid var(--ps-border)' : '1px solid #e4e4e7',
          borderRadius: dark ? 4 : 12,
          boxShadow: dark ? '0 8px 28px rgba(0,0,0,0.6)' : '0 12px 40px rgba(0,0,0,0.12)',
          padding: 4,
        }}>
          {models.map(m => {
            const isActive = m.key === value;
            return (
              <button
                key={m.key}
                onClick={() => { onChange(m.key); setOpen(false); }}
                style={{
                  width: '100%',
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '8px 10px', borderRadius: dark ? 3 : 8,
                  border: 'none',
                  background: isActive ? (dark ? 'var(--ps-accent-soft)' : '#eef2ff') : 'transparent',
                  cursor: 'pointer', textAlign: 'left',
                }}
                onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = dark ? 'var(--ps-bg-panel-alt)' : '#fafafa'; }}
                onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <span style={{
                  width: 8, height: 8, borderRadius: 999,
                  background: m.accent, flexShrink: 0,
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    display: 'flex', alignItems: 'baseline', gap: 6,
                    fontSize: 12, fontWeight: 700,
                    color: dark ? 'var(--ps-text-primary)' : '#18181b',
                  }}>
                    {m.label}
                    <span style={{ fontSize: 10, fontWeight: 500, color: dark ? 'var(--ps-text-muted)' : '#a1a1aa' }}>
                      · {m.sub}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: dark ? 'var(--ps-text-muted)' : '#71717a', marginTop: 2 }}>
                    {m.tag}
                  </div>
                </div>
                {isActive && (
                  <span style={{
                    width: 14, height: 14, borderRadius: 999,
                    background: m.accent, color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 9, fontWeight: 900,
                  }}>✓</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
