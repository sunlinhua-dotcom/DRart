'use client';

// ============================================
// useUserFonts (M5.2) — 把用户上传的字体动态注入到 document
// 在用户进入需要字体的页面(SmartCanvas / TextOverlay editor)时挂载
// ============================================

import { useEffect, useState } from 'react';
import { listFontsAction } from '@/app/actions/brand-actions';
import type { FontRow } from '@/lib/db';

export interface LoadedFont {
  family: string;
  format: string;
  url: string;
}

export function useUserFonts(enabled = true): {
  fonts: LoadedFont[];
  loading: boolean;
  error: string | null;
} {
  const [fonts, setFonts] = useState<LoadedFont[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);

    listFontsAction()
      .then((rows: FontRow[]) => {
        if (cancelled) return;
        const loaded: LoadedFont[] = [];
        for (const row of rows) {
          const url = `/api/fonts/${row.filename}`;
          // 动态创建 FontFace
          try {
            const ff = new FontFace(row.family, `url(${url}) format("${row.format}")`, {
              weight: String(row.weight ?? 400),
              style: row.style ?? 'normal',
            });
            ff.load().then(() => {
              document.fonts.add(ff);
            }).catch(err => {
              console.warn('[useUserFonts] load failed:', row.family, err);
            });
            loaded.push({ family: row.family, format: row.format, url });
          } catch (err) {
            console.warn('[useUserFonts] FontFace ctor failed:', row.family, err);
          }
        }
        setFonts(loaded);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [enabled]);

  return { fonts, loading, error };
}
