'use client';

import { useAppStore } from '@/lib/store';
import { getMarkActions } from '../MarkActionsContext';
import { Crosshair, Image as ImageIcon, Type, Info } from 'lucide-react';

/**
 * Photoshop-style properties panel — shows context about whatever
 * is selected on the canvas (pin / overlay / text / nothing).
 */
export default function PSPropertiesPanel() {
  const markPins = useAppStore(s => s.markPins);
  const activePin = useAppStore(s => s.activePin);
  const updateMarkPin = useAppStore(s => s.updateMarkPin);
  const removeMarkPin = useAppStore(s => s.removeMarkPin);
  const canvasOverlays = useAppStore(s => s.canvasOverlays);
  const activeOverlay = useAppStore(s => s.activeOverlay);
  const updateCanvasOverlay = useAppStore(s => s.updateCanvasOverlay);
  const textOverlays = useAppStore(s => s.textOverlays);
  const activeTextOverlay = useAppStore(s => s.activeTextOverlay);
  const updateTextOverlay = useAppStore(s => s.updateTextOverlay);
  const selectedAspectRatio = useAppStore(s => s.selectedAspectRatio);

  const pin = activePin ? markPins.find(p => p.id === activePin) : null;
  const ov = activeOverlay ? canvasOverlays.find(o => o.id === activeOverlay) : null;
  const txt = activeTextOverlay ? textOverlays.find(t => t.id === activeTextOverlay) : null;

  if (pin) {
    return (
      <div style={{ padding: 12, fontSize: 11, color: 'var(--ps-text-primary)' }}>
        <Row icon={<Crosshair size={11} />} label="标记点" value={`#${markPins.indexOf(pin) + 1}`} />
        <Row label="位置" value={`${Math.round(pin.rx * 100)}% × ${Math.round(pin.ry * 100)}%`} />
        <Row label="识别" value={pin.identifying ? '识别中…' : pin.identifiedObject?.label || pin.positionDesc} />
        <Row label="SAM" value={pin.useSAM ? '已启用' : '未启用'} />

        <Label>指令</Label>
        <textarea
          className="ps-input"
          value={pin.instruction}
          onChange={(e) => updateMarkPin(pin.id, { instruction: e.target.value })}
          placeholder="描述对该区域的编辑要求…"
          rows={5}
          style={{ width: '100%', resize: 'vertical' }}
        />

        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          <button
            className="ps-btn"
            onClick={() => removeMarkPin(pin.id)}
          >
            删除
          </button>
          <button
            className="ps-btn"
            data-variant="primary"
            style={{ flex: 1 }}
            onClick={() => getMarkActions().submit?.()}
          >
            提交所有标记
          </button>
        </div>
      </div>
    );
  }

  if (ov) {
    return (
      <div style={{ padding: 12, fontSize: 11, color: 'var(--ps-text-primary)' }}>
        <Row icon={<ImageIcon size={11} />} label="素材层" value={ov.label} />
        <Row label="类型" value={ov.type} />
        <Row label="位置" value={`${Math.round(ov.rx * 100)}% × ${Math.round(ov.ry * 100)}%`} />
        <Row label="尺寸" value={`${Math.round(ov.rw * 100)}% × ${Math.round(ov.rh * 100)}%`} />

        <Label>旋转</Label>
        <input
          type="range" min={-180} max={180}
          value={ov.rotation}
          onChange={(e) => updateCanvasOverlay(ov.id, { rotation: Number(e.target.value) })}
          style={{ width: '100%' }}
        />
        <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>{ov.rotation}°</div>

        <Label>可见</Label>
        <button
          className="ps-btn"
          onClick={() => updateCanvasOverlay(ov.id, { visible: !ov.visible })}
        >
          {ov.visible ? '隐藏' : '显示'}
        </button>
      </div>
    );
  }

  if (txt) {
    return (
      <div style={{ padding: 12, fontSize: 11, color: 'var(--ps-text-primary)' }}>
        <Row icon={<Type size={11} />} label="文字层" value={txt.text.slice(0, 20)} />
        <Label>内容</Label>
        <textarea
          className="ps-input"
          value={txt.text}
          rows={3}
          onChange={(e) => updateTextOverlay(txt.id, { text: e.target.value })}
          style={{ width: '100%', resize: 'vertical' }}
        />
        <Label>字色</Label>
        <input
          type="color"
          value={txt.color}
          onChange={(e) => updateTextOverlay(txt.id, { color: e.target.value })}
          style={{ width: 40, height: 22 }}
        />
        <Label>字重</Label>
        <select
          className="ps-input"
          value={txt.fontWeight}
          onChange={(e) => updateTextOverlay(txt.id, { fontWeight: e.target.value as 'normal' | 'bold' })}
        >
          <option value="normal">常规</option>
          <option value="bold">粗体</option>
        </select>
        <Label>对齐</Label>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['left', 'center', 'right'] as const).map(a => (
            <button
              key={a}
              className="ps-btn"
              data-variant={txt.textAlign === a ? 'primary' : undefined}
              onClick={() => updateTextOverlay(txt.id, { textAlign: a })}
            >
              {a === 'left' ? '左' : a === 'center' ? '中' : '右'}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 未选中 → 画布信息
  return (
    <div style={{ padding: 12, fontSize: 11, color: 'var(--ps-text-secondary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Info size={12} />
        <span style={{ color: 'var(--ps-text-primary)', fontWeight: 600 }}>画布信息</span>
      </div>
      <Row label="比例" value={selectedAspectRatio} />
      <Row label="标记点" value={markPins.length.toString()} />
      <Row label="素材图层" value={canvasOverlays.length.toString()} />
      <Row label="文字图层" value={textOverlays.length.toString()} />

      <div style={{
        marginTop: 16, padding: 10, background: 'var(--ps-bg-panel-alt)',
        borderRadius: 3, color: 'var(--ps-text-muted)', fontSize: 10, lineHeight: 1.5,
      }}>
        在画布上点选标记点 / 素材层 / 文字层以显示其属性。<br />
        切换工具快捷键：V / M / W / C / E / T / H / Z
      </div>
    </div>
  );
}

function Row({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6,
      padding: '3px 0', fontSize: 11,
      borderBottom: '1px solid var(--ps-border-divider)',
    }}>
      {icon}
      <span style={{ color: 'var(--ps-text-secondary)' }}>{label}</span>
      <span style={{ marginLeft: 'auto', color: 'var(--ps-text-primary)', fontWeight: 600 }}>{value}</span>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      marginTop: 10, marginBottom: 4,
      fontSize: 10, color: 'var(--ps-text-muted)',
      textTransform: 'uppercase', letterSpacing: 0.5,
    }}>
      {children}
    </div>
  );
}
