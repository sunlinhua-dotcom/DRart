'use client';

// PS 风格深色 confirm modal — 替代 window.confirm。
// 用法:
//   <ConfirmProvider>{...}</ConfirmProvider>
//   const confirm = useConfirm();
//   await confirm({ title:'删除项目', message:'...', confirmText:'删除', danger:true })  → boolean

import { createContext, useCallback, useContext, useState, useRef, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** danger=true 时确认按钮变红色 */
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<ConfirmOptions>({ message: '' });
  const resolverRef = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((input) => {
    const o = typeof input === 'string' ? { message: input } : input;
    setOpts({
      title: o.title || '确认操作',
      message: o.message,
      confirmText: o.confirmText || '确认',
      cancelText: o.cancelText || '取消',
      danger: !!o.danger,
    });
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    setOpen(false);
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      {open && (
        <div
          onClick={() => handleClose(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(2px)',
            animation: 'cp-fade 0.15s ease',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              minWidth: 360, maxWidth: 480,
              background: 'var(--ps-bg-panel, #1d1d1d)',
              border: '1px solid var(--ps-border, #000)',
              borderRadius: 6,
              boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
              color: 'var(--ps-text-primary, #e6e6e6)',
              fontSize: 13,
              animation: 'cp-pop 0.18s ease',
            }}
          >
            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 14px',
              borderBottom: '1px solid var(--ps-border-soft, #474747)',
              background: 'var(--ps-bg-panel-header, #474747)',
              borderRadius: '6px 6px 0 0',
              fontWeight: 600,
            }}>
              {opts.danger && <AlertTriangle size={14} color="var(--ps-warning, #f5a623)" />}
              <span style={{ flex: 1 }}>{opts.title}</span>
              <button
                onClick={() => handleClose(false)}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--ps-text-secondary, #b3b3b3)',
                  padding: 2, display: 'flex',
                }}
                title="关闭"
              >
                <X size={14} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '16px 14px', lineHeight: 1.6 }}>
              {opts.message}
            </div>

            {/* Footer buttons */}
            <div style={{
              display: 'flex', justifyContent: 'flex-end', gap: 8,
              padding: '10px 14px',
              borderTop: '1px solid var(--ps-border-soft, #474747)',
            }}>
              <button
                onClick={() => handleClose(false)}
                style={{
                  padding: '5px 14px', borderRadius: 3,
                  background: 'var(--ps-bg-panel-alt, #2a2a2a)',
                  border: '1px solid var(--ps-border-soft, #474747)',
                  color: 'var(--ps-text-primary, #e6e6e6)',
                  fontSize: 12, cursor: 'pointer',
                }}
              >
                {opts.cancelText}
              </button>
              <button
                onClick={() => handleClose(true)}
                style={{
                  padding: '5px 14px', borderRadius: 3,
                  background: opts.danger ? 'var(--ps-danger, #e34850)' : 'var(--ps-accent, #2680eb)',
                  border: 'none',
                  color: '#fff',
                  fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}
                autoFocus
              >
                {opts.confirmText}
              </button>
            </div>
          </div>

          <style>{`
            @keyframes cp-fade { from { opacity:0 } to { opacity:1 } }
            @keyframes cp-pop  { from { transform:scale(0.96); opacity:0 } to { transform:scale(1); opacity:1 } }
          `}</style>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (fn) return fn;
  // 没有 Provider 时降级到 window.confirm,避免运行时崩
  return async (input) => {
    if (typeof window === 'undefined') return true;
    const o = typeof input === 'string' ? { message: input } : input;
    return window.confirm(o.message || '确认?');
  };
}
