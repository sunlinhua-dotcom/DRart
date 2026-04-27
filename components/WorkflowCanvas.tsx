'use client';

// ============================================
// DIGIREPUB SUPERART — 节点式工作流画布
// 使用 @xyflow/react 构建可视化创作树
// ============================================

import { useCallback, useState, useMemo, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type NodeProps,
  type EdgeProps,
  type Node,
  Handle,
  Position,
  getBezierPath,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useWorkflowStore, type WorkflowNodeData } from '@/lib/workflow-store';
import { multiViewAction } from '@/app/actions/multi-view';
import { addGeneratedImage } from '@/app/actions/db-actions';
import {
  Grid3X3, Grid2X2, Trash2, Download, Maximize2, X, Loader2,
  ImageOff, Palette, Expand, Eraser, Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';

// ─── 自定义图片节点 ────────────────────
function ImageNode({ id, data, selected }: NodeProps<Node<WorkflowNodeData>>) {
  const { removeNode, setSelectedNode, toggleGroupCollapse, collapsedGroups } = useWorkflowStore();
  const [hovered, setHovered] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const status = data.status ?? 'ready';
  const isPending = status === 'pending';
  const isFailed = status === 'failed';
  const isGroupLeadCollapsed = !!data.isGroupLead && !!data.groupId && collapsedGroups.has(data.groupId);
  const isGroupLeadExpanded = !!data.isGroupLead && !!data.groupId && !collapsedGroups.has(data.groupId);

  // P2-4: ESC 关闭放大预览
  useEffect(() => {
    if (!enlarged) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setEnlarged(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enlarged]);

  // 操作类型图标映射
  const opIcon = useMemo(() => {
    const t = data.operationType || '';
    if (t.includes('背景') || t.includes('remove')) return <ImageOff size={10} />;
    if (t.includes('风格') || t.includes('style')) return <Palette size={10} />;
    if (t.includes('扩展') || t.includes('outpaint')) return <Expand size={10} />;
    if (t.includes('擦除') || t.includes('erase')) return <Eraser size={10} />;
    if (data.isMultiView) return <Grid3X3 size={10} />;
    return <ImageIcon size={10} />;
  }, [data]);

  const borderColor = isFailed
    ? '#e34850'
    : isPending
      ? '#6366f1'
      : selected
        ? '#6366f1'
        : '#3a3a3a';

  return (
    <>
      <Handle type="target" position={Position.Left} style={{ background: '#a78bfa', width: 8, height: 8 }} />

      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => setSelectedNode(id)}
        style={{
          width: 160,
          background: '#1D1D1D',
          borderRadius: 8,
          border: `${selected || isPending || isFailed ? 2 : 1}px ${isPending ? 'dashed' : 'solid'} ${borderColor}`,
          boxShadow: selected
            ? '0 0 0 3px rgba(99,102,241,0.25), 0 8px 24px rgba(0,0,0,0.4)'
            : isGroupLeadCollapsed
              ? '6px 6px 0 -2px #1D1D1D, 6px 6px 0 -1px #3a3a3a, 12px 12px 0 -4px #1D1D1D, 12px 12px 0 -3px #3a3a3a, 0 4px 12px rgba(0,0,0,0.3)'
              : '0 2px 10px rgba(0,0,0,0.3)',
          overflow: 'hidden',
          transition: 'all 0.2s',
          cursor: 'pointer',
          animation: isPending ? 'psPulseBorder 1.6s ease-in-out infinite' : undefined,
        }}
      >
        {/* 图片缩略图 */}
        <div style={{ position: 'relative', width: '100%', paddingTop: '100%', background: '#2B2B2B' }}>
          {data.imageData ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.imageData}
              alt={data.label}
              style={{
                position: 'absolute', top: 0, left: 0,
                width: '100%', height: '100%',
                objectFit: 'cover',
                opacity: isPending ? 0.3 : 1,
              }}
            />
          ) : (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {isFailed
                ? <AlertTriangle size={24} color="#e34850" />
                : <Loader2 size={24} className="anim-spin" color="#6366f1" />
              }
            </div>
          )}

          {/* Pending 居中提示 — 带 elapsed 反馈 */}
          {isPending && data.imageData === '' && (
            <PendingProgress startedAt={data.timestamp} />
          )}

          {/* Failed 覆盖 */}
          {isFailed && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(227,72,80,0.1)', color: '#e34850',
              fontSize: 9, fontWeight: 700, letterSpacing: 0.5, gap: 4,
            }}>
              <AlertTriangle size={20} />
              <span>失败</span>
            </div>
          )}

          {/* 视角标签 */}
          {data.viewAngle && (
            <div style={{
              position: 'absolute', top: 4, left: 4,
              padding: '2px 6px', borderRadius: 3,
              background: 'rgba(99,102,241,0.9)', color: '#fff',
              fontSize: 9, fontWeight: 700,
            }}>
              {data.viewAngle}
            </div>
          )}

          {/* 多视图组折叠/展开徽标 — 点击切换组所有兄弟节点的 hidden 状态 */}
          {data.isGroupLead && data.groupId && (
            <button
              onClick={(e) => { e.stopPropagation(); toggleGroupCollapse(data.groupId!); }}
              title={isGroupLeadCollapsed ? `展开 ${data.groupSize} 张` : '折叠这一组'}
              style={{
                position: 'absolute', bottom: 4, left: 4,
                padding: '3px 8px', borderRadius: 10,
                background: isGroupLeadCollapsed ? 'rgba(99,102,241,0.95)' : 'rgba(0,0,0,0.7)',
                color: '#fff', cursor: 'pointer',
                fontSize: 9, fontWeight: 700,
                border: 'none',
                display: 'flex', alignItems: 'center', gap: 3,
                boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                zIndex: 2,
              }}
            >
              {isGroupLeadCollapsed ? `▶ ${data.operation || ''} ${data.groupSize}张` : `▼ 折叠`}
            </button>
          )}

          {/* v2: 用户打的 tag */}
          {data.tag && (
            <div style={{
              position: 'absolute', top: 4, right: 4,
              padding: '2px 6px', borderRadius: 3,
              background: data.tagColor || '#2680EB', color: '#fff',
              fontSize: 9, fontWeight: 700,
              boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
            }}>
              {data.tag}
            </div>
          )}

          {/* 悬浮操作条 */}
          {hovered && !isPending && data.imageData && (
            <div style={{
              position: 'absolute', bottom: 4, right: 4,
              display: 'flex', gap: 3,
            }}>
              <button
                onClick={(e) => { e.stopPropagation(); setEnlarged(true); }}
                style={{
                  width: 22, height: 22, borderRadius: 3,
                  border: 'none', background: 'rgba(0,0,0,0.6)',
                  color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Maximize2 size={11} />
              </button>
              <a
                href={data.imageData}
                download={`${data.label}.png`}
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: 22, height: 22, borderRadius: 3,
                  border: 'none', background: 'rgba(0,0,0,0.6)',
                  color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  textDecoration: 'none',
                }}
              >
                <Download size={11} />
              </a>
              <button
                onClick={(e) => { e.stopPropagation(); removeNode(id); }}
                style={{
                  width: 22, height: 22, borderRadius: 3,
                  border: 'none', background: 'rgba(227,72,80,0.85)',
                  color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Trash2 size={11} />
              </button>
            </div>
          )}
        </div>

        {/* 节点标签 */}
        <div style={{
          padding: '5px 8px',
          display: 'flex', alignItems: 'center', gap: 4,
          borderTop: '1px solid #2B2B2B',
        }}>
          <span style={{ color: '#a78bfa', flexShrink: 0 }}>{opIcon}</span>
          <span style={{
            flex: 1, fontSize: 11, fontWeight: 500,
            color: '#E6E6E6', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {data.label}
          </span>
          <span style={{ fontSize: 9, color: '#808080', flexShrink: 0 }}>
            {new Date(data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      <Handle type="source" position={Position.Right} style={{ background: '#6366f1', width: 8, height: 8 }} />

      {/* 放大预览 Modal */}
      {enlarged && (
        <div
          onClick={() => setEnlarged(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            // 不透明背景 + 模糊,避免画布上的兄弟节点透过来遮主图
            background: 'rgba(0,0,0,0.96)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'zoom-out',
          }}
        >
          <button
            onClick={() => setEnlarged(false)}
            style={{
              position: 'absolute', top: 20, right: 20,
              width: 36, height: 36, borderRadius: '50%',
              border: 'none', background: 'rgba(255,255,255,0.2)',
              color: '#fff', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={data.imageData}
            alt={data.label}
            style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 12 }}
          />
        </div>
      )}
    </>
  );
}

// ─── Pending 节点的进度反馈(elapsed-aware)──────────
function PendingProgress({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const tick = () => setElapsed((Date.now() - startedAt) / 1000);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const stage = elapsed < 15 ? '生成中…'
    : elapsed < 40 ? `渲染中 (${Math.round(elapsed)}s)`
    : elapsed < 80 ? `即将完成 (${Math.round(elapsed)}s)`
    : `等候 AI 响应 (${Math.round(elapsed)}s)`;

  return (
    <div style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      color: '#B3B3B3', fontSize: 9, fontWeight: 600,
      letterSpacing: 0.5, gap: 6,
    }}>
      <Loader2 size={22} className="anim-spin" color="#6366f1" />
      <span>{stage}</span>
    </div>
  );
}

// ─── 自定义连线（标注操作文字）──────────
function OperationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <path
        id={id}
        d={edgePath}
        style={{
          ...style,
          strokeWidth: 2,
          stroke: '#a78bfa',
          fill: 'none',
        }}
      />
      {/* 连线上的操作标签 */}
      {data?.operation && (
        <foreignObject
          x={labelX - 45}
          y={labelY - 10}
          width={90}
          height={20}
          style={{ overflow: 'visible' }}
        >
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '2px 6px', borderRadius: 4,
            background: '#f5f3ff', border: '1px solid #ddd6fe',
            fontSize: 9, fontWeight: 500, color: '#6d28d9',
            whiteSpace: 'nowrap',
          }}>
            {String(data.operation)}
          </div>
        </foreignObject>
      )}
    </>
  );
}

// React Flow 要求 nodeTypes/edgeTypes 在模块级稳定，否则每次都触发重新初始化
// 把映射放在模块顶层，所有 WorkflowCanvasInner 实例共享同一个引用
const NODE_TYPES = { imageNode: ImageNode };
const EDGE_TYPES = { operationEdge: OperationEdge };

// ─── 主组件 ─────────────────────────────
export interface WorkflowCanvasHandle {
  /** 把相机平滑移动到指定节点 */
  focusNode: (nodeId: string, zoom?: number) => void;
  /** 自适应所有节点 */
  fitAll: (padding?: number) => void;
}

interface WorkflowCanvasProps {
  projectId: number;
  currentImageData?: string;
  /** 双击节点时触发（进入单图编辑模式） */
  onNodeDoubleClick?: (nodeId: string) => void;
  /** 右键节点时触发 */
  onNodeContextMenu?: (nodeId: string, clientX: number, clientY: number) => void;
  /** 是否以深色主题渲染 */
  dark?: boolean;
  /** 隐藏内置的三视/九视顶部工具栏（由外部的 ActionBar 接管） */
  hideTopToolbar?: boolean;
}

// WorkflowCanvas 分两层：外层 Provider + 内层组件（后者用 useReactFlow）
const WorkflowCanvas = forwardRef<WorkflowCanvasHandle, WorkflowCanvasProps>(function WorkflowCanvas(props, ref) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner {...props} outerRef={ref} />
    </ReactFlowProvider>
  );
});
export default WorkflowCanvas;

interface InnerProps extends WorkflowCanvasProps {
  outerRef: React.ForwardedRef<WorkflowCanvasHandle>;
}

function WorkflowCanvasInner({ projectId, onNodeDoubleClick, onNodeContextMenu, dark, hideTopToolbar, outerRef }: InnerProps) {
  const {
    nodes, edges, selectedNodeId,
    addMultiViewNodes,
    setSelectedNode,
  } = useWorkflowStore();

  const reactFlow = useReactFlow();

  useImperativeHandle(outerRef, () => ({
    focusNode: (nodeId, zoom = 1.25) => {
      const node = useWorkflowStore.getState().nodes.find(n => n.id === nodeId);
      if (!node) return;
      const NODE_W = 160, NODE_H = 200;
      reactFlow.setCenter(
        node.position.x + NODE_W / 2,
        node.position.y + NODE_H / 2,
        { zoom, duration: 450 },
      );
    },
    fitAll: (padding = 0.3) => {
      reactFlow.fitView({ padding, duration: 350 });
    },
  }), [reactFlow]);

  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState('');
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // P0-5: 卸载时清掉 setTimeout，避免 "state update on unmounted component"
  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        clearTimeout(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, []);

  // 节点数据由 page.tsx 加载项目时统一灌入 workflow store
  // WorkflowCanvas 只负责渲染，不再自行初始化节点

  // 节点类型注册（已移至模块级 NODE_TYPES / EDGE_TYPES，避免 React Flow 重新初始化警告）

  // 多视图生成
  const handleMultiView = useCallback(async (mode: '3-view' | '9-view') => {
    const targetId = selectedNodeId || nodes[nodes.length - 1]?.id;
    if (!targetId) return;

    const node = nodes.find(n => n.id === targetId);
    if (!node?.data.imageData) return;

    setGenerating(true);
    const label = mode === '3-view' ? '三视图' : '九视图';
    setGenProgress(`正在生成${label}...`);

    try {
      const result = await multiViewAction({
        imageData: node.data.imageData,
        mode,
      });

      if (result.success) {
        const successViews = result.views
          .filter(v => v.imageData)
          .map(v => ({
            imageData: v.imageData!,
            angle: v.angle,
          }));

        if (successViews.length > 0) {
          // P0-1: 并行写库，任一失败不影响其它成功项（Promise.allSettled）
          const settled = await Promise.allSettled(
            successViews.map(v =>
              addGeneratedImage({
                projectId,
                prompt: `${label} - ${v.angle}`,
                imageData: v.imageData,
                width: 1024, height: 1024, aspectRatio: '1:1',
                parentId: node.data.dbId as number,
                extraData: JSON.stringify({ operation: label, viewAngle: v.angle }),
                createdAt: new Date(),
              })
            )
          );
          const viewResultsWithDbId: Array<{ imageData: string; angle: string; dbId: number }> = [];
          settled.forEach((r, i) => {
            if (r.status === 'fulfilled') {
              viewResultsWithDbId.push({ ...successViews[i], dbId: r.value });
            } else {
              console.error('[WorkflowCanvas] addGeneratedImage failed:', r.reason);
            }
          });
          if (viewResultsWithDbId.length > 0) {
            addMultiViewNodes(targetId, viewResultsWithDbId, label);
          }
        }
        setGenProgress(`${label}完成：${successViews.length}/${result.views.length} 张成功`);
      } else {
        setGenProgress(`${label}失败: ${result.error}`);
      }
    } catch (err) {
      console.error('[WorkflowCanvas] multi-view error:', err);
      setGenProgress('生成出错');
    } finally {
      // P0-5: 保存 timer 句柄，卸载时清掉
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(() => {
        setGenerating(false);
        setGenProgress('');
        progressTimerRef.current = null;
      }, 2000);
    }
  }, [selectedNodeId, nodes, addMultiViewNodes, projectId]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodeClick={(_, node) => setSelectedNode(node.id)}
        onNodeDoubleClick={(_, node) => onNodeDoubleClick?.(node.id)}
        onNodeContextMenu={(e, node) => {
          e.preventDefault();
          onNodeContextMenu?.(node.id, e.clientX, e.clientY);
        }}
        onPaneClick={() => setSelectedNode(null)}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{ animated: true }}
        style={{ background: dark ? '#2B2B2B' : '#fafafa' }}
      >
        <Background color={dark ? '#3A3A3A' : '#e4e4e7'} gap={20} />
        <Controls
          position="bottom-left"
          style={{ borderRadius: 3, overflow: 'hidden' }}
        />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(n) => {
            const nd = n.data as WorkflowNodeData | undefined;
            if (!nd) return '#6366f1';
            if (nd.tagColor) return nd.tagColor;
            if (nd.status === 'pending') return '#fbbf24';
            if (nd.status === 'failed') return '#e34850';
            return '#6366f1';
          }}
          maskColor={dark ? 'rgba(0,0,0,0.35)' : 'rgba(99,102,241,0.08)'}
          // 限制尺寸，避免在右下角盖住画布关键区域
          style={{
            borderRadius: 3, overflow: 'hidden',
            background: dark ? '#1D1D1D' : '#fff',
            border: dark ? '1px solid #474747' : '1px solid #e4e4e7',
            width: 140, height: 100,
          }}
        />
      </ReactFlow>

      {/* 顶部工具栏（旧版快捷操作；PS 壳内由 ActionBar 接管，可隐藏） */}
      {!hideTopToolbar && (
        <div style={{
          position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
          display: 'flex', gap: 6, padding: 6, borderRadius: 12,
          background: '#fff', border: '1px solid #e4e4e7',
          boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
          zIndex: 10,
        }}>
          <button
            onClick={() => handleMultiView('3-view')}
            disabled={generating || nodes.length === 0}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '7px 14px', borderRadius: 8,
              border: 'none', background: generating ? '#e5e7eb' : '#6366f1',
              color: '#fff', fontSize: 12, fontWeight: 600,
              cursor: generating ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
            }}
          >
            <Grid2X2 size={14} />
            三视图
          </button>
          <button
            onClick={() => handleMultiView('9-view')}
            disabled={generating || nodes.length === 0}
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '7px 14px', borderRadius: 8,
              border: 'none', background: generating ? '#e5e7eb' : '#8b5cf6',
              color: '#fff', fontSize: 12, fontWeight: 600,
              cursor: generating ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
            }}
          >
            <Grid3X3 size={14} />
            九视图
          </button>
          {nodes.length === 0 && (
            <span style={{ fontSize: 11, color: '#a1a1aa', alignSelf: 'center', marginLeft: 8 }}>
              请先生成一张图片
            </span>
          )}
        </div>
      )}

      {/* 生成进度浮层 */}
      {generating && (
        <div style={{
          position: 'absolute', top: 70, left: '50%', transform: 'translateX(-50%)',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 20px', borderRadius: 999,
          background: '#6366f1', color: '#fff',
          fontSize: 12, fontWeight: 600,
          boxShadow: '0 4px 16px rgba(99,102,241,0.3)',
          zIndex: 10,
        }}>
          <Loader2 size={14} className="anim-spin" />
          {genProgress}
        </div>
      )}

      {/* 空状态（仅旧调用方需要；PS 壳已处理空状态） */}
      {nodes.length === 0 && !hideTopToolbar && (
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <div style={{ textAlign: 'center', color: '#a1a1aa' }}>
            <Grid3X3 size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
            <p style={{ fontSize: 16, fontWeight: 600 }}>工作流画布</p>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              在画布中生成图片后，编辑操作将自动形成节点树
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
