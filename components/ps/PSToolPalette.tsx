'use client';

import { useAppStore, type PsTool } from '@/lib/store';
import {
  MousePointer,        // V
  Crosshair,           // M (Mark)
  Wand2,               // W (Magic)
  Expand,              // C (Crop/Outpaint)
  Eraser,              // E
  Type,                // T
  Hand,                // H
  Search,              // Z (Zoom)
} from 'lucide-react';

interface Tool {
  id: PsTool;
  icon: React.ReactNode;
  label: string;
  shortcut: string;
}

const TOOLS: Tool[] = [
  { id: 'move',   icon: <MousePointer size={17} />, label: '移动 / 选择',       shortcut: 'V' },
  { id: 'mark',   icon: <Crosshair size={17} />,    label: '标记 — 语义编辑',   shortcut: 'M' },
  { id: 'magic',  icon: <Wand2 size={17} />,        label: '魔术棒 — 识别元素', shortcut: 'W' },
  { id: 'crop',   icon: <Expand size={17} />,       label: '裁切 / 画布扩展',    shortcut: 'C' },
  { id: 'eraser', icon: <Eraser size={17} />,       label: '智能擦除',           shortcut: 'E' },
  { id: 'text',   icon: <Type size={17} />,         label: '文字',              shortcut: 'T' },
  { id: 'hand',   icon: <Hand size={17} />,         label: '抓手 — 平移',        shortcut: 'H' },
  { id: 'zoom',   icon: <Search size={17} />,       label: '缩放',              shortcut: 'Z' },
];

export default function PSToolPalette() {
  const activeTool = useAppStore(s => s.activeTool);
  const setActiveTool = useAppStore(s => s.setActiveTool);
  const setMarkMode = useAppStore(s => s.setMarkMode);

  // 切工具时同步 SmartCanvas 的 markMode
  const handlePick = (id: PsTool) => {
    setActiveTool(id);
    setMarkMode(id === 'mark');
  };

  return (
    <div
      style={{
        width: 'var(--ps-w-tool-palette)',
        flexShrink: 0,
        background: 'var(--ps-bg-panel-header)',
        borderRight: '1px solid var(--ps-border)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '6px 0',
        gap: 2,
        userSelect: 'none',
      }}
    >
      {TOOLS.map((tool, i) => {
        const isActive = activeTool === tool.id;
        return (
          <div key={tool.id} style={{ position: 'relative' }}>
            <button
              onClick={() => handlePick(tool.id)}
              data-active={isActive}
              title={`${tool.label} (${tool.shortcut})`}
              className="ps-tool-btn"
              style={{
                position: 'relative',
              }}
            >
              {tool.icon}
            </button>
            {/* 分组分隔线 */}
            {(i === 0 || i === 3 || i === 5) && (
              <div style={{
                width: 28,
                height: 1,
                margin: '2px auto',
                background: 'var(--ps-border-divider)',
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}
