'use client';

import { useEffect, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

/**
 * Sets body[data-ps-shell="true"] while mounted so dark-theme
 * scrollbars / fallback rules apply. Cleans up on unmount so
 * the rest of the app (home, project list) stays light.
 */
export default function PSShell({ children }: Props) {
  useEffect(() => {
    document.body.dataset.psShell = 'true';
    return () => {
      delete document.body.dataset.psShell;
    };
  }, []);

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--ps-bg-app)',
      color: 'var(--ps-text-primary)',
      overflow: 'hidden',
      fontFamily: 'var(--font-body)',
    }}>
      {children}
    </div>
  );
}
