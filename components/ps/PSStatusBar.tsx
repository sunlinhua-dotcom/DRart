'use client';

import { useAppStore } from '@/lib/store';
import { useWorkflowStore } from '@/lib/workflow-store';
import PSCreditMeter from './PSCreditMeter';

export default function PSStatusBar() {
  const markPins = useAppStore(s => s.markPins);
  const canvasImage = useAppStore(s => s.canvasImage);
  const generationStatus = useAppStore(s => s.generationStatus);
  const canvasOverlays = useAppStore(s => s.canvasOverlays);
  const textOverlays = useAppStore(s => s.textOverlays);
  const activeTool = useAppStore(s => s.activeTool);
  const selectedAspectRatio = useAppStore(s => s.selectedAspectRatio);
  const generatedCount = useAppStore(s => s.generatedImages.length);
  const nodesCount = useWorkflowStore(s => s.nodes.length);

  const isBusy = generationStatus === 'generating' || generationStatus === 'thinking';

  return (
    <div
      style={{
        height: 'var(--ps-row-status)',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '0 10px',
        background: 'var(--ps-bg-statusbar)',
        borderTop: '1px solid var(--ps-border)',
        color: 'var(--ps-text-muted)',
        fontSize: 10,
        userSelect: 'none',
      }}
    >
      {/* 工具 */}
      <Item label="工具" value={labelFor(activeTool)} />
      <Divider />
      <Item label="比例" value={selectedAspectRatio} />
      <Divider />
      <Item label="标记" value={`${markPins.length}/10`} />
      <Divider />
      <Item label="素材" value={canvasOverlays.length.toString()} />
      <Divider />
      <Item label="文字" value={textOverlays.length.toString()} />
      <Divider />
      <Item label="版本" value={nodesCount.toString()} />
      <Divider />
      <Item label="库" value={`${generatedCount} 张`} />

      {/* 状态 + Credits Meter (M6.2) */}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
        <PSCreditMeter />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            width: 7, height: 7, borderRadius: 999,
            background: isBusy ? 'var(--ps-warning)' : canvasImage ? 'var(--ps-success)' : 'var(--ps-text-muted)',
            boxShadow: isBusy ? '0 0 6px var(--ps-warning)' : 'none',
          }} />
          <span style={{ color: 'var(--ps-text-secondary)' }}>
            {isBusy ? 'AI 生成中…' : canvasImage ? '就绪' : '空闲'}
          </span>
        </div>
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 3 }}>
      <span>{label}</span>
      <strong style={{ color: 'var(--ps-text-secondary)', fontWeight: 600 }}>{value}</strong>
    </span>
  );
}
function Divider() {
  return <div style={{ width: 1, height: 12, background: 'var(--ps-border-divider)' }} />;
}

function labelFor(t: string) {
  return ({
    move: '移动', mark: 'Mark', magic: '魔术棒', crop: '画布扩展',
    eraser: '擦除', text: '文字', hand: '抓手', zoom: '缩放',
  } as Record<string, string>)[t] || t;
}
