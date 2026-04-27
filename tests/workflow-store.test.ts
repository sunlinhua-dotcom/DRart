import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkflowStore } from '@/lib/workflow-store';

/**
 * Workflow store unit tests — covers the key invariants:
 * - add / remove / undo / redo
 * - pending node resolve / fail / cancel
 * - topology queries (parent / children / siblings)
 * - tag / label (no topology churn)
 */

function reset() {
  useWorkflowStore.getState().clearWorkflow();
}

beforeEach(() => reset());

describe('workflow-store: basic add/remove', () => {
  it('adds a source node and selects it', () => {
    const id = useWorkflowStore.getState().addSourceNode(101, 'data:img;base64,abc', '根节点');
    const nodes = useWorkflowStore.getState().nodes;
    expect(nodes).toHaveLength(1);
    expect(nodes[0].id).toBe('101');
    expect(nodes[0].data.status).toBe('ready');
    expect(id).toBe('101');
  });

  it('adds a child and produces an edge', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'root');
    useWorkflowStore.getState().addChildNode(2, '1', 'b', 'derived', '子 1');
    const { nodes, edges } = useWorkflowStore.getState();
    expect(nodes.map(n => n.id)).toEqual(['1', '2']);
    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ source: '1', target: '2' });
  });

  it('removeNode cascades to descendants', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    useWorkflowStore.getState().addChildNode(2, '1', 'b', 'c');
    useWorkflowStore.getState().addChildNode(3, '2', 'c', 'c');
    useWorkflowStore.getState().removeNode('1');
    expect(useWorkflowStore.getState().nodes).toHaveLength(0);
    expect(useWorkflowStore.getState().edges).toHaveLength(0);
  });
});

describe('workflow-store: pending nodes', () => {
  it('adds a pending child and resolves to a real node', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    const pid = useWorkflowStore.getState().addPendingChildNode('1', 'generate', '等生成');
    expect(pid).toMatch(/^pending_/);
    let nodes = useWorkflowStore.getState().nodes;
    expect(nodes.find(n => n.id === pid)?.data.status).toBe('pending');
    expect(useWorkflowStore.getState().edges).toHaveLength(1);

    useWorkflowStore.getState().resolvePendingNode(pid, 42, 'data:new');
    nodes = useWorkflowStore.getState().nodes;
    expect(nodes.map(n => n.id).sort()).toEqual(['1', '42']);
    expect(useWorkflowStore.getState().edges[0]).toMatchObject({ source: '1', target: '42' });
    expect(nodes.find(n => n.id === '42')?.data.status).toBe('ready');
  });

  it('failPendingNode keeps the placeholder but marks it failed', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    const pid = useWorkflowStore.getState().addPendingChildNode('1', 'generate', '失败');
    useWorkflowStore.getState().failPendingNode(pid, 'test');
    const n = useWorkflowStore.getState().nodes.find(n => n.id === pid);
    expect(n?.data.status).toBe('failed');
  });

  it('removePendingNode drops the placeholder and its edge', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    const pid = useWorkflowStore.getState().addPendingChildNode('1', 'generate', 'cancel');
    useWorkflowStore.getState().removePendingNode(pid);
    expect(useWorkflowStore.getState().nodes).toHaveLength(1);
    expect(useWorkflowStore.getState().edges).toHaveLength(0);
  });

  it('addPendingMultiViewNodes creates N placeholders', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    const pids = useWorkflowStore.getState().addPendingMultiViewNodes('1', 3, '三视图', ['正面', '侧面', '背面']);
    expect(pids).toHaveLength(3);
    expect(useWorkflowStore.getState().nodes.filter(n => n.data.status === 'pending')).toHaveLength(3);
    expect(useWorkflowStore.getState().edges).toHaveLength(3);
  });
});

describe('workflow-store: topology queries', () => {
  it('getParentId / getChildIds / getSiblingIds', () => {
    const wf = useWorkflowStore.getState();
    wf.addSourceNode(1, 'a', 'r');
    wf.addChildNode(2, '1', 'b', 'c');
    wf.addChildNode(3, '1', 'c', 'c');
    wf.addChildNode(4, '2', 'd', 'c');
    expect(useWorkflowStore.getState().getParentId('2')).toBe('1');
    expect(useWorkflowStore.getState().getChildIds('1').sort()).toEqual(['2', '3']);
    expect(useWorkflowStore.getState().getSiblingIds('2')).toEqual(['3']);
    expect(useWorkflowStore.getState().getSiblingIds('1')).toEqual([]);
  });
});

describe('workflow-store: undo/redo', () => {
  it('undo removes the last added node; redo re-adds it', () => {
    const wf = useWorkflowStore.getState();
    wf.addSourceNode(1, 'a', 'r');
    wf.addChildNode(2, '1', 'b', 'c');
    expect(useWorkflowStore.getState().nodes).toHaveLength(2);

    useWorkflowStore.getState().undo();
    expect(useWorkflowStore.getState().nodes).toHaveLength(1);
    expect(useWorkflowStore.getState().canRedo()).toBe(true);

    useWorkflowStore.getState().redo();
    expect(useWorkflowStore.getState().nodes).toHaveLength(2);
  });

  it('undo after removeNode restores the tree', () => {
    const wf = useWorkflowStore.getState();
    wf.addSourceNode(1, 'a', 'r');
    wf.addChildNode(2, '1', 'b', 'c');
    wf.removeNode('1');
    expect(useWorkflowStore.getState().nodes).toHaveLength(0);
    useWorkflowStore.getState().undo();
    expect(useWorkflowStore.getState().nodes).toHaveLength(2);
  });
});

describe('workflow-store: tag / label', () => {
  it('setNodeTag stores tag + color', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'r');
    useWorkflowStore.getState().setNodeTag('1', '海报', '#ff0000');
    const n = useWorkflowStore.getState().nodes.find(n => n.id === '1');
    expect(n?.data.tag).toBe('海报');
    expect(n?.data.tagColor).toBe('#ff0000');
  });

  it('setNodeLabel updates the visible label', () => {
    useWorkflowStore.getState().addSourceNode(1, 'a', 'old');
    useWorkflowStore.getState().setNodeLabel('1', 'new');
    expect(useWorkflowStore.getState().nodes.find(n => n.id === '1')?.data.label).toBe('new');
  });
});
