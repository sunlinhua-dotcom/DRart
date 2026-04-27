'use client';

// ============================================
// i18n hook 与 helper
// ============================================

import { useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { MESSAGES, DEFAULT_LOCALE, type Locale, type MessageKey } from './messages';

/** 语言偏好持久化到 localStorage 的 key */
const STORAGE_KEY = 'superart.locale';

/** 简易插值：把 {name} 替换成 vars[name] */
function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

/** 在 React 组件外用（server component / 工具函数）*/
export function tStatic(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const dict = MESSAGES[locale] || MESSAGES[DEFAULT_LOCALE];
  return interpolate(dict[key] || (MESSAGES[DEFAULT_LOCALE] as Record<string, string>)[key] || key, vars);
}

/**
 * useT — 在客户端组件里取翻译
 * @example const t = useT();   <span>{t('home.hero.title')}</span>
 */
export function useT() {
  const locale = useAppStore(s => s.locale) || DEFAULT_LOCALE;
  return (key: MessageKey, vars?: Record<string, string | number>) => tStatic(locale, key, vars);
}

/** 切换语言（持久化 + 通知 store） */
export function setLocale(locale: Locale) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, locale);
  }
  useAppStore.getState().setLocale(locale);
}

/** 启动时从 localStorage 读，与 store 同步（在最外层 layout 调用一次即可） */
export function useLocaleBootstrap(): void {
  const setLocaleStore = useAppStore(s => s.setLocale);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (saved && (saved === 'zh-CN' || saved === 'en')) {
      setLocaleStore(saved);
    }
  }, [setLocaleStore]);
}

export type { Locale, MessageKey };
