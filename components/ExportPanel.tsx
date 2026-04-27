'use client';

import { useCallback } from 'react';
import { X, Download } from 'lucide-react';
import { useAppStore } from '@/lib/store';

export default function ExportPanel() {
  const { generatedImages, showExportPanel, setShowExportPanel } = useAppStore();

  const handleDownloadSingle = useCallback((imageData: string, index: number) => {
    const link = document.createElement('a');
    link.href = imageData;
    link.download = `superart-${index + 1}.png`;
    link.click();
  }, []);

  const handleDownloadAll = useCallback(async () => {
    for (let i = 0; i < generatedImages.length; i++) {
      const link = document.createElement('a');
      link.href = generatedImages[i].imageData;
      link.download = `superart-${i + 1}.png`;
      link.click();
      await new Promise(r => setTimeout(r, 300));
    }
  }, [generatedImages]);

  if (!showExportPanel) return null;

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
      }}
      onClick={() => setShowExportPanel(false)}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 480, maxHeight: '78vh',
          borderRadius: 6,
          background: 'var(--ps-bg-panel)',
          border: '1px solid var(--ps-border)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
          overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
          color: 'var(--ps-text-primary)',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--ps-border)',
          background: 'var(--ps-bg-panel-header)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Download size={14} color="var(--ps-accent)" />
            <span style={{ fontSize: 13, fontWeight: 700 }}>导出作品</span>
            <span style={{
              fontSize: 10, padding: '2px 7px', borderRadius: 3,
              background: 'var(--ps-bg-panel-alt)', color: 'var(--ps-text-secondary)',
              fontWeight: 600,
            }}>{generatedImages.length} 张</span>
          </div>
          <button
            onClick={() => setShowExportPanel(false)}
            style={{
              width: 24, height: 24, borderRadius: 3,
              border: 'none', background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'var(--ps-text-secondary)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--ps-bg-panel-alt)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <X size={13} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
          {generatedImages.length === 0 ? (
            <p style={{
              textAlign: 'center', fontSize: 12,
              color: 'var(--ps-text-muted)', padding: 40,
            }}>
              暂无可导出的作品
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {generatedImages.map((img, i) => (
                <div
                  key={img.id || i}
                  style={{
                    position: 'relative',
                    borderRadius: 4,
                    overflow: 'hidden',
                    border: '1px solid var(--ps-border-soft)',
                    background: 'var(--ps-bg-panel-alt)',
                    aspectRatio: '1 / 1',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.imageData} alt={`#${i + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <button
                    onClick={() => handleDownloadSingle(img.imageData, i)}
                    title="下载"
                    style={{
                      position: 'absolute', bottom: 4, right: 4,
                      width: 24, height: 24, borderRadius: 3,
                      border: 'none', background: 'rgba(0,0,0,0.7)',
                      color: '#fff', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      opacity: 0.85,
                    }}
                  >
                    <Download size={11} />
                  </button>
                  <div style={{
                    position: 'absolute', top: 4, left: 4,
                    padding: '1px 6px', borderRadius: 2,
                    background: 'rgba(0,0,0,0.6)', color: '#fff',
                    fontSize: 9, fontWeight: 700,
                  }}>#{i + 1}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '10px 16px',
          borderTop: '1px solid var(--ps-border)',
          background: 'var(--ps-bg-panel-header)',
          display: 'flex', justifyContent: 'flex-end', gap: 8,
        }}>
          <button
            onClick={() => setShowExportPanel(false)}
            className="ps-btn"
          >取消</button>
          <button
            onClick={handleDownloadAll}
            disabled={generatedImages.length === 0}
            className="ps-btn"
            data-variant="primary"
          >
            <Download size={11} />
            全部下载（{generatedImages.length}）
          </button>
        </div>
      </div>
    </div>
  );
}
