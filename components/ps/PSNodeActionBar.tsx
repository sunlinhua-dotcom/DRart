'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useWorkflowStore } from '@/lib/workflow-store';
import { useAppStore } from '@/lib/store';
import {
  Send, Crosshair, Grid2X2, Grid3X3, Eraser, Palette,
  Expand, ImageOff, Download, Trash2, ArrowUpRightSquare,
  Wand2, Image as ImageIcon, Sparkles, Loader2,
} from 'lucide-react';
import { fileToBase64 } from '@/lib/api';

type QuickOp =
  | 'mark' | '3-view' | '9-view'
  | 'remove-bg' | 'replace-bg' | 'outpaint'
  | 'erase' | 'style' | 'text-separate';

interface Props {
  /** called when user wants to enter single-node editing (SmartCanvas modal) */
  onEnterNodeEdit: (nodeId: string) => void;
  /** called when user sends a prompt — ActionBar delegates child-node creation to parent */
  onPromptSubmit: (parentNodeId: string, prompt: string, referenceImages: string[]) => Promise<void>;
  /** multi-view generation */
  onMultiView: (parentNodeId: string, mode: '3-view' | '9-view') => Promise<void>;
  /** direct single-shot AI ops (remove-bg / erase / style / outpaint) */
  onRunAiOp: (parentNodeId: string, op: QuickOp, extra?: string) => Promise<void>;
  /** delete node */
  onDeleteNode: (nodeId: string) => void;
  busy?: boolean;
}

/**
 * Photoshop-style bottom action bar for node graph.
 * Shows selected-node thumbnail + prompt input + quick ops.
 * ALL ops produce a CHILD NODE of the selected parent — N8N style.
 */
export default function PSNodeActionBar({
  onEnterNodeEdit,
  onPromptSubmit,
  onMultiView,
  onRunAiOp,
  onDeleteNode,
  busy,
}: Props) {
  const nodes = useWorkflowStore(s => s.nodes);
  const selectedNodeId = useWorkflowStore(s => s.selectedNodeId);
  const setSelectedNode = useWorkflowStore(s => s.setSelectedNode);

  const [prompt, setPrompt] = useState('');
  const [refs, setRefs] = useState<string[]>([]);
  const [showSceneInput, setShowSceneInput] = useState(false);
  const [showEraseInput, setShowEraseInput] = useState(false);
  const [showStyleInput, setShowStyleInput] = useState(false);
  const [showOutpaintPicker, setShowOutpaintPicker] = useState(false);
  const [subInput, setSubInput] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // 选中节点自动聚焦（如果只有一个节点就自动选）
  useEffect(() => {
    if (!selectedNodeId && nodes.length > 0) {
      setSelectedNode(nodes[nodes.length - 1].id);
    }
  }, [nodes, selectedNodeId, setSelectedNode]);

  const selectedNode = selectedNodeId ? nodes.find(n => n.id === selectedNodeId) : null;
  const hasGraph = nodes.length > 0;

  const send = useCallback(async () => {
    if (!selectedNode || !prompt.trim()) return;
    await onPromptSubmit(selectedNode.id, prompt.trim(), refs);
    setPrompt('');
    setRefs([]);
  }, [selectedNode, prompt, refs, onPromptSubmit]);

  const pickFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      if (refs.length >= 4) break;
      const b64 = await fileToBase64(f);
      setRefs(prev => [...prev, b64]);
    }
    e.target.value = '';
  }, [refs.length]);

  // 初始态：没有任何节点 → 显示"首次生成"提示
  if (!hasGraph) {
    return (
      <div style={barStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--ps-text-secondary)', fontSize: 12 }}>
          <Sparkles size={14} color="var(--ps-accent)" />
          <span>无节点。请在右侧「生成」面板输入提示词以创建首个节点。</span>
        </div>
      </div>
    );
  }

  return (
    <div style={barStyle}>
      {/* 左侧：选中节点缩略图 + 信息 */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        paddingRight: 10, borderRight: '1px solid var(--ps-border-divider)',
        minWidth: 160,
      }}>
        {selectedNode ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedNode.data.imageData}
              alt=""
              style={{
                width: 36, height: 36, objectFit: 'cover',
                borderRadius: 3, border: '1px solid var(--ps-border-soft)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ps-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {selectedNode.data.label}
              </div>
              <div style={{ fontSize: 10, color: 'var(--ps-text-muted)', marginTop: 1 }}>
                选中节点 · 新操作将挂右侧
              </div>
            </div>
          </>
        ) : (
          <span style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
            点击任一节点以选中
          </span>
        )}
      </div>

      {/* 中间：提示词输入（主要交互） */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', gap: 6,
        background: 'var(--ps-bg-panel-alt)',
        border: '1px solid var(--ps-border-soft)',
        borderRadius: 3,
        padding: '0 8px', minHeight: 32,
      }}>
        {/* 参考图缩略 */}
        {refs.map((r, i) => (
          <div key={i} style={{ position: 'relative', flexShrink: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r} alt="" style={{ width: 22, height: 22, objectFit: 'cover', borderRadius: 2 }} />
            <button
              onClick={() => setRefs(prev => prev.filter((_, idx) => idx !== i))}
              style={{
                position: 'absolute', top: -4, right: -4,
                width: 12, height: 12, borderRadius: 999,
                background: 'var(--ps-danger)', color: '#fff',
                border: 'none', cursor: 'pointer',
                fontSize: 8, lineHeight: '12px',
              }}
            >×</button>
          </div>
        ))}

        <input type="file" ref={fileRef} accept="image/*" multiple hidden onChange={pickFile} />
        <button
          className="ps-tool-btn"
          style={{ width: 26, height: 26 }}
          title="附加参考图"
          onClick={() => fileRef.current?.click()}
          disabled={refs.length >= 4}
        >
          <ImageIcon size={14} />
        </button>

        <input
          className="ps-input"
          placeholder={selectedNode ? `基于选中节点「${selectedNode.data.label}」的下一稿修改…` : '先选中一个节点'}
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          disabled={!selectedNode || busy}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && prompt.trim()) {
              e.preventDefault();
              send();
            }
          }}
          style={{
            flex: 1, background: 'transparent', border: 'none', padding: 0,
            color: 'var(--ps-text-primary)', fontSize: 12, outline: 'none',
          }}
        />

        <button
          className="ps-btn"
          data-variant="primary"
          disabled={!selectedNode || !prompt.trim() || busy}
          onClick={send}
          title="生成子节点（Enter）"
          style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 12px' }}
        >
          {busy ? <Loader2 size={11} className="anim-spin" /> : <Send size={11} />}
          <span>生成子节点</span>
        </button>
      </div>

      {/* 右侧：快捷操作按钮组 */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 2,
        paddingLeft: 10, borderLeft: '1px solid var(--ps-border-divider)',
      }}>
        <QuickBtn
          icon={<Crosshair size={14} />}
          label="Mark"
          title="进入该节点的标记编辑（M）"
          disabled={!selectedNode || busy}
          onClick={() => selectedNode && onEnterNodeEdit(selectedNode.id)}
        />
        <QuickBtn
          icon={<Grid2X2 size={14} />}
          label="三视"
          title="生成正/侧/背 三视图"
          disabled={!selectedNode || busy}
          onClick={() => selectedNode && onMultiView(selectedNode.id, '3-view')}
        />
        <QuickBtn
          icon={<Grid3X3 size={14} />}
          label="九视"
          title="360° 九视图"
          disabled={!selectedNode || busy}
          onClick={() => selectedNode && onMultiView(selectedNode.id, '9-view')}
        />
        <Divider />
        <QuickBtn
          icon={<ImageOff size={14} />}
          label="去背"
          title="移除背景"
          disabled={!selectedNode || busy}
          onClick={() => selectedNode && onRunAiOp(selectedNode.id, 'remove-bg')}
        />
        <QuickBtn
          icon={<Wand2 size={14} />}
          label="换景"
          title="替换背景（输入场景）"
          disabled={!selectedNode || busy}
          onClick={() => { setShowSceneInput(true); setSubInput(''); }}
        />
        <QuickBtn
          icon={<Expand size={14} />}
          label="扩展"
          title="Outpaint 扩展画布"
          disabled={!selectedNode || busy}
          onClick={() => { setShowOutpaintPicker(true); }}
        />
        <QuickBtn
          icon={<Eraser size={14} />}
          label="擦除"
          title="智能擦除对象（输入描述）"
          disabled={!selectedNode || busy}
          onClick={() => { setShowEraseInput(true); setSubInput(''); }}
        />
        <QuickBtn
          icon={<Palette size={14} />}
          label="风格"
          title="风格迁移（输入风格）"
          disabled={!selectedNode || busy}
          onClick={() => { setShowStyleInput(true); setSubInput(''); }}
        />
        <Divider />
        <QuickBtn
          icon={<ArrowUpRightSquare size={14} />}
          label="放大"
          title="进入单图编辑模式"
          disabled={!selectedNode}
          onClick={() => selectedNode && onEnterNodeEdit(selectedNode.id)}
        />
        <QuickBtn
          icon={<Download size={14} />}
          label=""
          title="下载该节点图像"
          disabled={!selectedNode}
          onClick={() => {
            if (!selectedNode) return;
            const a = document.createElement('a');
            a.href = selectedNode.data.imageData;
            a.download = `${selectedNode.data.label}.png`;
            a.click();
          }}
        />
        <QuickBtn
          icon={<Trash2 size={14} />}
          label=""
          title="删除该节点（连同子节点）"
          disabled={!selectedNode}
          onClick={() => {
            if (!selectedNode) return;
            if (confirm(`删除节点「${selectedNode.data.label}」及其所有子节点？`)) {
              onDeleteNode(selectedNode.id);
            }
          }}
        />
      </div>

      {/* 子输入浮层：换景 / 擦除 / 风格 */}
      {(showSceneInput || showEraseInput || showStyleInput) && (
        <SubInputPopover
          label={showSceneInput ? '换景 — 描述新背景' : showEraseInput ? '擦除 — 描述要擦除的对象' : '风格 — 描述风格'}
          placeholder={
            showSceneInput ? '例：赛博朋克夜景街头' :
            showEraseInput ? '例：画面右下角的水印' :
            '例：浮世绘风格'
          }
          value={subInput}
          onChange={setSubInput}
          onCommit={() => {
            if (!selectedNode || !subInput.trim()) return;
            if (showSceneInput) onRunAiOp(selectedNode.id, 'replace-bg', subInput.trim());
            else if (showEraseInput) onRunAiOp(selectedNode.id, 'erase', subInput.trim());
            else if (showStyleInput) onRunAiOp(selectedNode.id, 'style', subInput.trim());
            setShowSceneInput(false); setShowEraseInput(false); setShowStyleInput(false);
          }}
          onCancel={() => {
            setShowSceneInput(false); setShowEraseInput(false); setShowStyleInput(false);
          }}
        />
      )}
      {showOutpaintPicker && (
        <OutpaintPopover
          onPick={(dir) => {
            if (selectedNode) onRunAiOp(selectedNode.id, 'outpaint', dir);
            setShowOutpaintPicker(false);
          }}
          onCancel={() => setShowOutpaintPicker(false)}
        />
      )}
    </div>
  );
}

const barStyle: React.CSSProperties = {
  height: 56, flexShrink: 0,
  display: 'flex', alignItems: 'center',
  gap: 10, padding: '0 12px',
  background: 'var(--ps-bg-panel)',
  borderTop: '1px solid var(--ps-border)',
  color: 'var(--ps-text-primary)',
  position: 'relative',
};

function QuickBtn({ icon, label, title, disabled, onClick }: {
  icon: React.ReactNode; label: string; title: string; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button
      className="ps-tool-btn"
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={{
        width: label ? 44 : 32, height: 32,
        flexDirection: 'column',
        gap: 1,
        opacity: disabled ? 0.35 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {icon}
      {label && <span style={{ fontSize: 8, fontWeight: 600, lineHeight: 1 }}>{label}</span>}
    </button>
  );
}

function Divider() {
  return <div style={{ width: 1, height: 22, background: 'var(--ps-border-divider)', margin: '0 2px' }} />;
}

function SubInputPopover({ label, placeholder, value, onChange, onCommit, onCancel }: {
  label: string; placeholder: string;
  value: string; onChange: (v: string) => void;
  onCommit: () => void; onCancel: () => void;
}) {
  return (
    <div
      style={{
        position: 'absolute', bottom: '100%', right: 12,
        marginBottom: 8, padding: 10,
        background: 'var(--ps-bg-panel-header)',
        border: '1px solid var(--ps-border)',
        borderRadius: 3,
        boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
        display: 'flex', flexDirection: 'column', gap: 6,
        minWidth: 320, zIndex: 20,
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ps-text-primary)' }}>{label}</div>
      <input
        autoFocus
        className="ps-input"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') onCommit();
          else if (e.key === 'Escape') onCancel();
        }}
        style={{ width: '100%' }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
        <button className="ps-btn" onClick={onCancel}>取消</button>
        <button className="ps-btn" data-variant="primary" onClick={onCommit} disabled={!value.trim()}>执行</button>
      </div>
    </div>
  );
}

function OutpaintPopover({ onPick, onCancel }: { onPick: (dir: string) => void; onCancel: () => void }) {
  return (
    <div
      style={{
        position: 'absolute', bottom: '100%', right: 12,
        marginBottom: 8, padding: 10,
        background: 'var(--ps-bg-panel-header)',
        border: '1px solid var(--ps-border)',
        borderRadius: 3,
        boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
        display: 'flex', flexDirection: 'column', gap: 6,
        minWidth: 200, zIndex: 20,
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ps-text-primary)' }}>扩展画布方向</div>
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 4, width: 180,
      }}>
        <span />
        <button className="ps-btn" onClick={() => onPick('top')}>上</button>
        <span />
        <button className="ps-btn" onClick={() => onPick('left')}>左</button>
        <button className="ps-btn" onClick={() => onPick('all')}>四周</button>
        <button className="ps-btn" onClick={() => onPick('right')}>右</button>
        <span />
        <button className="ps-btn" onClick={() => onPick('bottom')}>下</button>
        <span />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="ps-btn" onClick={onCancel}>取消</button>
      </div>
    </div>
  );
}
