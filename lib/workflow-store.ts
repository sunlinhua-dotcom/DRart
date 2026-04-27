// ============================================
// DIGIREPUB SUPERART — 节点式工作流 Store
// 基于 Zustand 管理工作流节点和连线
// v2: pending 节点、undo/redo、tag、增量布局
// ============================================

import { create } from 'zustand';
import type { Node, Edge } from '@xyflow/react';

// ─── 节点数据类型 ──────────────────────
export interface WorkflowNodeData {
  label: string;
  imageData: string;          // base64 data URI（pending 时可能是空字符串）
  operation?: string;
  operationType?: string;
  timestamp: number;
  isMultiView?: boolean;
  viewAngle?: string;
  /** 同一次多视图调用的所有节点共享同一 groupId,用于折叠 */
  groupId?: string;
  /** 该节点是否是 group 的第一个(折叠时显示这一张) */
  isGroupLead?: boolean;
  /** group 总张数(显示在 lead 节点 badge 上) */
  groupSize?: number;
  dbId?: number;
  /** v2 新增：pending 表示"生成中"的幽灵节点 */
  status?: 'ready' | 'pending' | 'failed';
  /** v2 新增：用户打的彩色 tag（分支标签） */
  tag?: string;
  tagColor?: string;
  [key: string]: unknown;
}

export interface WorkflowEdgeData {
  operation: string;
  [key: string]: unknown;
}

// ─── Undo/Redo 快照 ───────────────────
interface Snapshot {
  nodes: Node<WorkflowNodeData>[];
  edges: Edge<WorkflowEdgeData>[];
  selectedNodeId: string | null;
  /** 折叠组状态也要快照,否则 undo 后折叠状态不一致 */
  collapsedGroups: Set<string>;
}
const UNDO_LIMIT = 30;

// ─── Store 状态 ────────────────────────
interface WorkflowState {
  nodes: Node<WorkflowNodeData>[];
  edges: Edge<WorkflowEdgeData>[];
  selectedNodeId: string | null;

  /** v2: undo/redo 栈 */
  undoStack: Snapshot[];
  redoStack: Snapshot[];

  /** 折叠的多视图组(默认全部折叠 - 视觉清爽,点击 lead 节点展开) */
  collapsedGroups: Set<string>;
  toggleGroupCollapse: (groupId: string) => void;

  /** 核心操作 */
  addSourceNode: (dbId: number, imageData: string, label: string) => string;
  addChildNode: (dbId: number, parentId: string, imageData: string, operation: string, label?: string) => string;
  addMultiViewNodes: (parentId: string, views: Array<{ dbId: number; imageData: string; angle: string }>, operation: string) => string[];

  /** v2: 幽灵 / pending 节点 —— 生成中先占位，完成后 resolve */
  addPendingChildNode: (parentId: string, operation: string, label: string) => string;
  addPendingMultiViewNodes: (parentId: string, count: number, operation: string, angleLabels: string[]) => string[];
  resolvePendingNode: (tempId: string, dbId: number, imageData: string) => void;
  failPendingNode: (tempId: string, reason?: string) => void;
  removePendingNode: (tempId: string) => void;

  /** 选择 / 导航 */
  setSelectedNode: (nodeId: string | null) => void;
  getParentId: (nodeId: string) => string | undefined;
  getChildIds: (nodeId: string) => string[];
  getSiblingIds: (nodeId: string) => string[];

  /** 删除 / 清空 */
  removeNode: (nodeId: string) => void;
  clearWorkflow: () => void;

  /** v2: tag / rename */
  setNodeTag: (nodeId: string, tag: string | undefined, color?: string) => void;
  setNodeLabel: (nodeId: string, label: string) => void;

  /** v2: undo / redo */
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  getNodeImage: (nodeId: string) => string | undefined;
}

// ─── 自动布局：简单的树形布局（P1-13: topology-hash 记忆化） ───
// 拓扑不变时（仅 label/tag/data 改动）短路返回缓存结果，避免无谓的 O(n+e) 树遍历
let _layoutCacheKey = '';
let _layoutCachePositions: Record<string, { x: number; y: number }> = {};

function topologyKey(nodes: Node<WorkflowNodeData>[], edges: Edge<WorkflowEdgeData>[]): string {
  const ids = nodes.map(n => n.id).sort().join(',');
  const es = edges.map(e => `${e.source}>${e.target}`).sort().join('|');
  return `${ids}#${es}`;
}

function autoLayout(
  nodes: Node<WorkflowNodeData>[],
  edges: Edge<WorkflowEdgeData>[],
  collapsedGroups: Set<string> = new Set(),
): Node<WorkflowNodeData>[] {
  if (nodes.length === 0) return nodes;

  // 缓存 key 含折叠状态(展/合时拓扑算同一棵但布局变了 → 单独维度)
  const collapseKey = Array.from(collapsedGroups).sort().join(',');
  const key = topologyKey(nodes, edges) + '#c=' + collapseKey;
  if (key === _layoutCacheKey) {
    return nodes.map(n => ({
      ...n,
      position: _layoutCachePositions[n.id] || n.position,
      hidden: shouldHideForCollapse(n, collapsedGroups),
    }));
  }

  const children: Record<string, string[]> = {};
  const hasParent = new Set<string>();
  for (const edge of edges) {
    if (!children[edge.source]) children[edge.source] = [];
    children[edge.source].push(edge.target);
    hasParent.add(edge.target);
  }

  const roots = nodes.filter(n => !hasParent.has(n.id));
  if (roots.length === 0) return nodes;

  const nodeMap: Record<string, Node<WorkflowNodeData>> = {};
  for (const n of nodes) nodeMap[n.id] = n;

  const NODE_W = 200;
  const NODE_H = 180;
  const GAP_X = 80;
  const GAP_Y = 60;
  const positions: Record<string, { x: number; y: number }> = {};

  // 把同 groupId 的节点放一堆,只有 lead 参与布局,其他直接叠在 lead 位置上
  function layoutSubtree(nodeId: string, depth: number, offsetY: number): number {
    const kids = children[nodeId] || [];
    if (kids.length === 0) {
      positions[nodeId] = { x: depth * (NODE_W + GAP_X), y: offsetY };
      return NODE_H + GAP_Y;
    }
    // 折叠组:同 groupId 的兄弟,折叠时只有 lead 占位,其他叠在 lead 上
    const visibleKids: string[] = [];
    const groupHidden: Record<string, string> = {};   // hiddenKidId → leadKidId
    const seenLeadByGroup: Record<string, string> = {};
    for (const kid of kids) {
      const kn = nodeMap[kid];
      const gid = kn?.data.groupId;
      if (gid && collapsedGroups.has(gid)) {
        if (seenLeadByGroup[gid]) {
          groupHidden[kid] = seenLeadByGroup[gid];
        } else {
          seenLeadByGroup[gid] = kid;
          visibleKids.push(kid);
        }
      } else {
        visibleKids.push(kid);
      }
    }
    let totalHeight = 0;
    for (const kid of visibleKids) {
      totalHeight += layoutSubtree(kid, depth + 1, offsetY + totalHeight);
    }
    // 隐藏的同组兄弟堆叠到 lead 位置(虽然 hidden 但保留 position 以防 unhide 时位置抖动)
    for (const [hiddenKid, leadKid] of Object.entries(groupHidden)) {
      positions[hiddenKid] = positions[leadKid];
    }
    const firstKid = positions[visibleKids[0]];
    const lastKid = positions[visibleKids[visibleKids.length - 1]];
    const centerY = ((firstKid?.y ?? 0) + (lastKid?.y ?? 0)) / 2;
    positions[nodeId] = { x: depth * (NODE_W + GAP_X), y: centerY };
    return totalHeight;
  }

  let currentY = 0;
  for (const root of roots) {
    currentY += layoutSubtree(root.id, 0, currentY);
  }

  // 写入缓存
  _layoutCacheKey = key;
  _layoutCachePositions = positions;

  return nodes.map(n => ({
    ...n,
    position: positions[n.id] || n.position,
    hidden: shouldHideForCollapse(n, collapsedGroups),
  }));
}

/** 折叠时,同组的非 lead 节点设为 hidden(react-flow 不渲染) */
function shouldHideForCollapse(n: Node<WorkflowNodeData>, collapsed: Set<string>): boolean {
  const gid = n.data.groupId;
  if (!gid) return false;
  if (!collapsed.has(gid)) return false;
  return !n.data.isGroupLead;
}

// ─── ID 生成器 ─────────────────────────
let nodeCounter = 0;
function genPendingId() {
  nodeCounter++;
  return `pending_${Date.now()}_${nodeCounter}`;
}

// ─── 快照 / Undo 工具 ─────────────────
function takeSnapshot(state: Pick<WorkflowState, 'nodes' | 'edges' | 'selectedNodeId' | 'collapsedGroups'>): Snapshot {
  return {
    nodes: state.nodes,  // 引用快照（不深拷贝，因为我们只做替换式更新）
    edges: state.edges,
    selectedNodeId: state.selectedNodeId,
    collapsedGroups: new Set(state.collapsedGroups),  // Set 必须深拷贝
  };
}

// ─── Store 创建 ────────────────────────
export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  undoStack: [],
  redoStack: [],
  collapsedGroups: new Set<string>(),

  toggleGroupCollapse: (groupId: string) => set(state => {
    const next = new Set(state.collapsedGroups);
    if (next.has(groupId)) next.delete(groupId);
    else next.add(groupId);
    return {
      collapsedGroups: next,
      nodes: autoLayout(state.nodes, state.edges, next),
    };
  }),

  // ════════ 核心增加 ════════

  addSourceNode: (dbId, imageData, label) => {
    const id = String(dbId);
    const newNode: Node<WorkflowNodeData> = {
      id, type: 'imageNode', position: { x: 0, y: 0 },
      data: { label, imageData, timestamp: Date.now(), dbId, status: 'ready' },
    };
    set(state => ({
      undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
      redoStack: [],
      nodes: autoLayout([...state.nodes, newNode], state.edges, state.collapsedGroups),
    }));
    return id;
  },

  addChildNode: (dbId, parentId, imageData, operation, label) => {
    const id = String(dbId);
    const newNode: Node<WorkflowNodeData> = {
      id, type: 'imageNode', position: { x: 0, y: 0 },
      data: {
        label: label || operation, imageData, operation, operationType: operation,
        timestamp: Date.now(), dbId, status: 'ready',
      },
    };
    const newEdge: Edge<WorkflowEdgeData> = {
      id: `e_${parentId}_${id}`, source: parentId, target: id,
      type: 'operationEdge', data: { operation }, animated: true,
    };
    set(state => {
      const updatedNodes = [...state.nodes, newNode];
      const updatedEdges = [...state.edges, newEdge];
      return {
        undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
        redoStack: [],
        nodes: autoLayout(updatedNodes, updatedEdges, state.collapsedGroups),
        edges: updatedEdges,
      };
    });
    return id;
  },

  addMultiViewNodes: (parentId, views, operation) => {
    const ids: string[] = [];
    const newNodes: Node<WorkflowNodeData>[] = [];
    const newEdges: Edge<WorkflowEdgeData>[] = [];
    const groupId = `mv_${operation}_${Date.now()}`;
    views.forEach((view, idx) => {
      const id = String(view.dbId);
      ids.push(id);
      newNodes.push({
        id, type: 'imageNode', position: { x: 0, y: 0 },
        data: {
          label: view.angle, imageData: view.imageData, operation,
          isMultiView: true, viewAngle: view.angle, timestamp: Date.now(),
          dbId: view.dbId, status: 'ready',
          groupId, isGroupLead: idx === 0, groupSize: views.length,
        },
      });
      newEdges.push({
        id: `e_${parentId}_${id}`, source: parentId, target: id,
        type: 'operationEdge', data: { operation: `${operation} → ${view.angle}` }, animated: true,
      });
    });
    set(state => {
      const nextCollapsed = new Set(state.collapsedGroups);
      nextCollapsed.add(groupId);  // 默认折叠 — 视觉清爽
      return {
        undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
        redoStack: [],
        collapsedGroups: nextCollapsed,
        nodes: autoLayout([...state.nodes, ...newNodes], [...state.edges, ...newEdges], nextCollapsed),
        edges: [...state.edges, ...newEdges],
      };
    });
    return ids;
  },

  // ════════ Pending / Ghost 节点 ════════

  addPendingChildNode: (parentId, operation, label) => {
    const tempId = genPendingId();
    const newNode: Node<WorkflowNodeData> = {
      id: tempId, type: 'imageNode', position: { x: 0, y: 0 },
      data: {
        label, imageData: '', operation, operationType: operation,
        timestamp: Date.now(), status: 'pending',
      },
    };
    const newEdge: Edge<WorkflowEdgeData> = {
      id: `e_${parentId}_${tempId}`, source: parentId, target: tempId,
      type: 'operationEdge', data: { operation }, animated: true,
    };
    set(state => ({
      nodes: autoLayout([...state.nodes, newNode], [...state.edges, newEdge], state.collapsedGroups),
      edges: [...state.edges, newEdge],
    }));
    return tempId;
  },

  addPendingMultiViewNodes: (parentId, count, operation, angleLabels) => {
    const ids: string[] = [];
    const newNodes: Node<WorkflowNodeData>[] = [];
    const newEdges: Edge<WorkflowEdgeData>[] = [];
    const groupId = `mv_${operation}_${Date.now()}`;
    for (let i = 0; i < count; i++) {
      const tempId = genPendingId();
      ids.push(tempId);
      newNodes.push({
        id: tempId, type: 'imageNode', position: { x: 0, y: 0 },
        data: {
          label: angleLabels[i] || `${operation} ${i + 1}`,
          imageData: '', operation,
          isMultiView: true, viewAngle: angleLabels[i],
          timestamp: Date.now(), status: 'pending',
          groupId, isGroupLead: i === 0, groupSize: count,
        },
      });
      newEdges.push({
        id: `e_${parentId}_${tempId}`, source: parentId, target: tempId,
        type: 'operationEdge', data: { operation: `${operation} → ${angleLabels[i] || ''}` }, animated: true,
      });
    }
    set(state => {
      const nextCollapsed = new Set(state.collapsedGroups);
      nextCollapsed.add(groupId);
      return {
        collapsedGroups: nextCollapsed,
        nodes: autoLayout([...state.nodes, ...newNodes], [...state.edges, ...newEdges], nextCollapsed),
        edges: [...state.edges, ...newEdges],
      };
    });
    return ids;
  },

  resolvePendingNode: (tempId, dbId, imageData) => {
    set(state => {
      // P1-13: tempId → realId 只是重命名，拓扑结构不变 → 跳过 autoLayout，沿用现有 position
      const realId = String(dbId);
      // 同步缓存里的 key（让下次 add 操作的拓扑哈希仍能命中）
      if (_layoutCachePositions[tempId]) {
        _layoutCachePositions[realId] = _layoutCachePositions[tempId];
        delete _layoutCachePositions[tempId];
        // 缓存 key 含 ids，需失效
        _layoutCacheKey = '';
      }
      const updatedNodes = state.nodes.map(n => {
        if (n.id !== tempId) return n;
        return {
          ...n,
          id: realId,
          data: { ...n.data, imageData, dbId, status: 'ready' as const },
        };
      });
      const updatedEdges = state.edges.map(e => ({
        ...e,
        id: e.id.replace(tempId, realId),
        source: e.source === tempId ? realId : e.source,
        target: e.target === tempId ? realId : e.target,
      }));
      return {
        nodes: updatedNodes,
        edges: updatedEdges,
        selectedNodeId: state.selectedNodeId === tempId ? realId : state.selectedNodeId,
      };
    });
  },

  failPendingNode: (tempId, reason) => {
    set(state => ({
      nodes: state.nodes.map(n => n.id === tempId
        ? { ...n, data: { ...n.data, status: 'failed' as const, operation: reason || n.data.operation } }
        : n),
    }));
  },

  removePendingNode: (tempId) => {
    set(state => {
      const updatedNodes = state.nodes.filter(n => n.id !== tempId);
      const updatedEdges = state.edges.filter(e => e.source !== tempId && e.target !== tempId);
      return {
        nodes: autoLayout(updatedNodes, updatedEdges, state.collapsedGroups),
        edges: updatedEdges,
        selectedNodeId: state.selectedNodeId === tempId ? null : state.selectedNodeId,
      };
    });
  },

  // ════════ 选择 / 导航 ════════

  setSelectedNode: (nodeId) => set({ selectedNodeId: nodeId }),

  getParentId: (nodeId) => {
    const edge = get().edges.find(e => e.target === nodeId);
    return edge?.source;
  },
  getChildIds: (nodeId) => get().edges.filter(e => e.source === nodeId).map(e => e.target),
  getSiblingIds: (nodeId) => {
    const parent = get().edges.find(e => e.target === nodeId)?.source;
    if (!parent) return [];
    return get().edges.filter(e => e.source === parent && e.target !== nodeId).map(e => e.target);
  },

  // ════════ 删除 / 清空 ════════

  removeNode: (nodeId) => {
    set(state => {
      const toDelete = new Set<string>();
      function collectChildren(id: string) {
        toDelete.add(id);
        for (const edge of state.edges) {
          if (edge.source === id && !toDelete.has(edge.target)) collectChildren(edge.target);
        }
      }
      collectChildren(nodeId);

      // 修:如果删的是 group lead,把同组的所有兄弟节点(隐藏的折叠成员)也一起删掉,
      // 否则这些隐藏成员会变成孤儿(连同他们的 children 子树)— 用户折叠状态下看不见也删不掉
      const target = state.nodes.find(n => n.id === nodeId);
      const groupId = target?.data.groupId;
      if (target?.data.isGroupLead && groupId) {
        for (const n of state.nodes) {
          if (n.data.groupId === groupId && !toDelete.has(n.id)) {
            collectChildren(n.id);
          }
        }
      }

      const updatedNodes = state.nodes.filter(n => !toDelete.has(n.id));
      const updatedEdges = state.edges.filter(e => !toDelete.has(e.source) && !toDelete.has(e.target));

      // 顺便清理 collapsedGroups 里失效的 groupId
      const surviving = new Set<string>();
      for (const n of updatedNodes) if (n.data.groupId) surviving.add(n.data.groupId);
      const nextCollapsed = new Set<string>();
      for (const gid of state.collapsedGroups) if (surviving.has(gid)) nextCollapsed.add(gid);

      return {
        undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
        redoStack: [],
        collapsedGroups: nextCollapsed,
        nodes: autoLayout(updatedNodes, updatedEdges, nextCollapsed),
        edges: updatedEdges,
        selectedNodeId: state.selectedNodeId && toDelete.has(state.selectedNodeId) ? null : state.selectedNodeId,
      };
    });
  },

  clearWorkflow: () => set({ nodes: [], edges: [], selectedNodeId: null, undoStack: [], redoStack: [], collapsedGroups: new Set<string>() }),

  // ════════ Tag / 重命名 ════════

  setNodeTag: (nodeId, tag, color) => {
    set(state => ({
      undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
      redoStack: [],
      nodes: state.nodes.map(n => n.id === nodeId
        ? { ...n, data: { ...n.data, tag, tagColor: color } }
        : n),
    }));
  },

  setNodeLabel: (nodeId, label) => {
    set(state => ({
      undoStack: [...state.undoStack.slice(-(UNDO_LIMIT - 1)), takeSnapshot(state)],
      redoStack: [],
      nodes: state.nodes.map(n => n.id === nodeId
        ? { ...n, data: { ...n.data, label } }
        : n),
    }));
  },

  // ════════ Undo / Redo ════════

  undo: () => {
    const { undoStack } = get();
    if (undoStack.length === 0) return;
    set(state => {
      const prev = undoStack[undoStack.length - 1];
      return {
        undoStack: undoStack.slice(0, -1),
        redoStack: [...state.redoStack, takeSnapshot(state)],
        nodes: prev.nodes,
        edges: prev.edges,
        selectedNodeId: prev.selectedNodeId,
        collapsedGroups: prev.collapsedGroups ?? new Set<string>(),
      };
    });
  },
  redo: () => {
    const { redoStack } = get();
    if (redoStack.length === 0) return;
    set(state => {
      const next = redoStack[redoStack.length - 1];
      return {
        redoStack: redoStack.slice(0, -1),
        undoStack: [...state.undoStack, takeSnapshot(state)],
        nodes: next.nodes,
        edges: next.edges,
        selectedNodeId: next.selectedNodeId,
        collapsedGroups: next.collapsedGroups ?? new Set<string>(),
      };
    });
  },
  canUndo: () => get().undoStack.length > 0,
  canRedo: () => get().redoStack.length > 0,

  getNodeImage: (nodeId) => {
    const node = get().nodes.find(n => n.id === nodeId);
    return node?.data?.imageData;
  },
}));
