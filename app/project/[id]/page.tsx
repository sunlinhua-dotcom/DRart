'use client';

import { useEffect, useCallback, useRef, use, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';

import SmartCanvas from '@/components/SmartCanvas';
import ElementActionPanel from '@/components/ElementActionPanel';
import LayerTree from '@/components/LayerTree';
import WorkflowCanvas, { type WorkflowCanvasHandle } from '@/components/WorkflowCanvas';
import AgentPanel from '@/components/AgentPanel';
import ExportPanel from '@/components/ExportPanel';

import PSShell from '@/components/ps/PSShell';
import PSMobileGate from '@/components/PSMobileGate';
import PSMenuBar from '@/components/ps/PSMenuBar';
import PSOptionsBar from '@/components/ps/PSOptionsBar';
import PSToolPalette from '@/components/ps/PSToolPalette';
import PSPanelDock, { TabIcons, type PanelTab } from '@/components/ps/PSPanelDock';
import PSStatusBar from '@/components/ps/PSStatusBar';
import PSGeneratePanel from '@/components/ps/PSGeneratePanel';
import PSBrandPanel from '@/components/ps/PSBrandPanel';
import PSVersionPanel from '@/components/ps/PSVersionPanel';
import PSHistoryPanel from '@/components/ps/PSHistoryPanel';
import PSPropertiesPanel from '@/components/ps/PSPropertiesPanel';
import PSNodeActionBar from '@/components/ps/PSNodeActionBar';
import PSNodeContextMenu, { type MenuAnchor } from '@/components/ps/PSNodeContextMenu';
import BatchStrategySelector from '@/components/BatchStrategySelector';
import type { BatchPlan } from '@/lib/batch-strategy';

import { useShallow } from 'zustand/react/shallow';
import { useAppStore, type DetectedElement } from '@/lib/store';
import { getImageDimensions } from '@/lib/api';
import { multiViewAction } from '@/app/actions/multi-view';
import { backgroundAction } from '@/app/actions/background';
import {
  getProject,
  getProjectMessages,
  getProjectImages,
  getProjectImageCount,
  addGeneratedImage,
  recordUsage,
} from '@/app/actions/db-actions';
import { useWorkflowStore } from '@/lib/workflow-store';
import { useGenerateImage } from '@/hooks/useGenerateImage';
import { ChevronLeft, Loader2, Network, Sparkles, ArrowRight } from 'lucide-react';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ prompt?: string; tag?: string; hasImages?: string; ratio?: string }>;
}

type Stage = 'graph' | 'node-edit';

export default function ProjectPage({ params, searchParams }: PageProps) {
  const { id } = use(params);
  const sp = use(searchParams);
  const projectId = parseInt(id);
  const router = useRouter();

  const hasInitialized = useRef(false);
  const workflowInitRef = useRef(false);
  const initPrompt = useRef(sp.prompt);
  const initTag = useRef(sp.tag);
  const initRatio = useRef(sp.ratio);
  // P2-20: handleGenerate + workflowRef + generationSeqRef 已收拢到 useGenerateImage hook
  // generationSeqRef 暴露出来供 handleMultiView / handleRunAiOp 共用同一 last-write-wins 计数器
  const { handleGenerate, workflowRef, generationSeqRef } = useGenerateImage(projectId);

  const [activeElement, setActiveElement] = useState<DetectedElement | null>(null);
  const [stage, setStage] = useState<Stage>('graph');
  const [ctxMenu, setCtxMenu] = useState<MenuAnchor | null>(null);
  const [compareSet, setCompareSet] = useState<Set<string>>(new Set());
  // 多视图策略选择器状态:用户点「三视/九视」时打开,选完才真正调用
  const [multiViewModal, setMultiViewModal] = useState<{
    parentNodeId: string; mode: '3-view' | '9-view'; count: number; label: string;
  } | null>(null);

  // #11: 用 useShallow 做浅比较，避免一次 set 其它字段导致整页重渲
  // P2-20: 已把仅用于 handleGenerate 的字段挪到 useGenerateImage hook 内部 subscribe
  const {
    setCurrentProject,
    messages,
    setMessages,
    generatedImages,
    setGeneratedImages,
    addStoreImage,
    generationStatus,
    setGenerationStatus,
    setAgentSteps,
    selectedAspectRatio,
    setSelectedAspectRatio,
    canvasMode,
    setCanvasMode,
    canvasImage,
    setCanvasImage,
    setSelectedElement,
    resetProjectScopedState,
  } = useAppStore(useShallow(s => ({
    setCurrentProject: s.setCurrentProject,
    messages: s.messages,
    setMessages: s.setMessages,
    generatedImages: s.generatedImages,
    setGeneratedImages: s.setGeneratedImages,
    addStoreImage: s.addGeneratedImage,
    generationStatus: s.generationStatus,
    setGenerationStatus: s.setGenerationStatus,
    setAgentSteps: s.setAgentSteps,
    selectedAspectRatio: s.selectedAspectRatio,
    setSelectedAspectRatio: s.setSelectedAspectRatio,
    canvasMode: s.canvasMode,
    setCanvasMode: s.setCanvasMode,
    canvasImage: s.canvasImage,
    setCanvasImage: s.setCanvasImage,
    setSelectedElement: s.setSelectedElement,
    resetProjectScopedState: s.resetProjectScopedState,
  })));

  const isProcessing = generationStatus === 'thinking' || generationStatus === 'generating';

  // 设置初始比例
  useEffect(() => {
    if (initRatio.current) setSelectedAspectRatio(initRatio.current);
  }, [setSelectedAspectRatio]);

  // P2-20: handleGenerate 的 145 行核心逻辑已搬到 hooks/useGenerateImage.ts

  /* ─────────────────────────────────────────
   * 加载项目（切项目先 reset state，避免泄漏）
   * ─────────────────────────────────────── */
  useEffect(() => {
    async function loadProject() {
      if (isNaN(projectId)) { router.replace('/'); return; }
      resetProjectScopedState();
      useWorkflowStore.getState().clearWorkflow();
      workflowInitRef.current = false;
      hasInitialized.current = false;
      setStage('graph');

      const project = await getProject(projectId);
      if (!project) {
        // 找不到 / 非本人项目 → 回首页（不暴露"存在但无权限"这一信息）
        router.replace('/');
        return;
      }
      setCurrentProject(project);
      const msgs = await getProjectMessages(projectId);
      setMessages(msgs);
      // #22: 分页加载，初始取最近 100 张（按创建时间最新的）
      // 项目图片以时间升序入库；为了取"最近"我们读全量计数，再按 offset 倒推
      const totalCount = await getProjectImageCount(projectId);
      const initialLimit = 100;
      const offset = Math.max(0, totalCount - initialLimit);
      const imgs = await getProjectImages(projectId, { limit: initialLimit, offset });
      setGeneratedImages(imgs);
      // 空项目首次进入 → 自动切到右侧「生成」tab,让用户立刻看到 prompt 输入框
      if (totalCount === 0) {
        useAppStore.getState().setActivePanelTab('generate');
      }
    }
    loadProject();
  }, [projectId, router, setCurrentProject, setMessages, setGeneratedImages, resetProjectScopedState]);

  /* 自动填充 workflow */
  useEffect(() => {
    if (generatedImages.length > 0 && !workflowInitRef.current) {
      workflowInitRef.current = true;
      const wf = useWorkflowStore.getState();
      wf.clearWorkflow();
      const sorted = [...generatedImages].sort((a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      // 解析 extraData
      type Parsed = { opDesc: string; viewAng: string };
      const parseExtra = (img: typeof sorted[number]): Parsed => {
        if (!img.extraData) return { opDesc: '', viewAng: '' };
        try {
          const p = JSON.parse(img.extraData);
          return { opDesc: p.operation || '', viewAng: p.viewAngle || '' };
        } catch { return { opDesc: '', viewAng: '' }; }
      };

      let prevId = '';
      // multi-view 缓冲:把连续相同 (parentId, operation) 的视图聚成组,一次性 addMultiViewNodes
      let mvBuf: { parentId: string; operation: string; views: Array<{ dbId: number; imageData: string; angle: string }> } | null = null;
      const flushMvBuf = () => {
        if (mvBuf && mvBuf.views.length > 0) {
          wf.addMultiViewNodes(mvBuf.parentId, mvBuf.views, mvBuf.operation);
        }
        mvBuf = null;
      };

      sorted.forEach((img, i) => {
        const { opDesc, viewAng } = parseExtra(img);
        const promptPreview = (img.prompt || '').slice(0, 18);
        const nodeLabel = viewAng || opDesc || promptPreview || (i === 0 ? '首次生成' : '修改');
        const edgeOp = viewAng ? `视图 → ${viewAng}` : opDesc || '修改';

        if (i === 0) {
          prevId = wf.addSourceNode(img.id!, img.imageData, nodeLabel);
          return;
        }

        const parentNodeId = img.parentId ? String(img.parentId) : prevId;
        const isMv = !!viewAng && !!opDesc;

        if (isMv) {
          // 跟当前 buf 同 (parent, operation) → 累积;不同 → flush + 新建
          if (mvBuf && mvBuf.parentId === parentNodeId && mvBuf.operation === opDesc) {
            mvBuf.views.push({ dbId: img.id!, imageData: img.imageData, angle: viewAng });
          } else {
            flushMvBuf();
            mvBuf = { parentId: parentNodeId, operation: opDesc, views: [{ dbId: img.id!, imageData: img.imageData, angle: viewAng }] };
          }
        } else {
          flushMvBuf();
          prevId = wf.addChildNode(img.id!, parentNodeId, img.imageData, edgeOp, nodeLabel);
        }
      });
      flushMvBuf();

      // 自动选中最近节点
      const latest = sorted[sorted.length - 1];
      wf.setSelectedNode(String(latest.id));
      setCanvasImage(latest.imageData);
    }
  }, [generatedImages, setCanvasImage]);

  /* 自动执行初始 prompt */
  useEffect(() => {
    if (hasInitialized.current) return;
    if (initPrompt.current && messages.length <= 1) {
      hasInitialized.current = true;
      handleGenerate(initPrompt.current, [], initTag.current || null);
    }
  }, [messages.length, handleGenerate]);

  /* ─────────────────────────────────────────
   * ActionBar 回调
   * ─────────────────────────────────────── */

  const handlePromptSubmit = useCallback(async (parentNodeId: string, prompt: string, refs: string[]) => {
    await handleGenerate(prompt, refs, null, parentNodeId);
  }, [handleGenerate]);

  const handleEnterNodeEdit = useCallback((nodeId: string) => {
    const wf = useWorkflowStore.getState();
    const node = wf.nodes.find(n => n.id === nodeId);
    if (!node) return;
    wf.setSelectedNode(nodeId);
    setCanvasImage(node.data.imageData);
    setCanvasMode('smart');
    setStage('node-edit');
  }, [setCanvasImage, setCanvasMode]);

  const handleExitNodeEdit = useCallback(() => {
    setStage('graph');
    useAppStore.getState().setMarkMode(false);
    useAppStore.getState().clearMarkPins();
  }, []);

  // 全局键盘：Esc 退出编辑 / ⌘Z redo undo / 方向键 parent/sibling 导航
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) return;

      if (e.key === 'Escape') {
        if (stage === 'node-edit') handleExitNodeEdit();
        else if (ctxMenu) setCtxMenu(null);
        return;
      }

      // Graph 级 Undo/Redo（#6）
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        const wf = useWorkflowStore.getState();
        if (e.shiftKey) { if (wf.canRedo()) wf.redo(); }
        else            { if (wf.canUndo()) wf.undo(); }
        return;
      }

      // 方向键导航（#7） — 仅 graph 模式有效
      if (stage !== 'graph') return;
      const wf = useWorkflowStore.getState();
      const current = wf.selectedNodeId;
      if (!current) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const pid = wf.getParentId(current);
        if (pid) { wf.setSelectedNode(pid); workflowRef.current?.focusNode(pid); }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const kids = wf.getChildIds(current);
        if (kids.length > 0) { wf.setSelectedNode(kids[0]); workflowRef.current?.focusNode(kids[0]); }
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const siblings = [current, ...wf.getSiblingIds(current)]
          .map(id => wf.nodes.find(n => n.id === id))
          .filter((n): n is NonNullable<typeof n> => !!n)
          .sort((a, b) => a.position.y - b.position.y);
        const idx = siblings.findIndex(n => n.id === current);
        if (idx === -1) return;
        const nextIdx = e.key === 'ArrowUp'
          ? Math.max(0, idx - 1)
          : Math.min(siblings.length - 1, idx + 1);
        const nid = siblings[nextIdx].id;
        if (nid !== current) { wf.setSelectedNode(nid); workflowRef.current?.focusNode(nid); }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleEnterNodeEdit(current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, handleExitNodeEdit, ctxMenu]);  // eslint-disable-line react-hooks/exhaustive-deps

  const handleNodeContextMenu = useCallback((nodeId: string, clientX: number, clientY: number) => {
    useWorkflowStore.getState().setSelectedNode(nodeId);
    setCtxMenu({ nodeId, clientX, clientY });
  }, []);

  const handleCompareToggle = useCallback((nodeId: string) => {
    setCompareSet(prev => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else if (next.size < 4) next.add(nodeId);  // 最多 4 个并排
      return next;
    });
  }, []);

  // 用户点「三视/九视」按钮 — 不立即生成,先弹 BatchStrategySelector 让用户选「独立(高质量)vs 网格(便宜模糊)」
  // 类型上声明 async 是为了匹配 PSNodeActionBar 的 onMultiView: Promise<void> 签名
  const handleMultiView = useCallback(async (parentNodeId: string, mode: '3-view' | '9-view'): Promise<void> => {
    const wf = useWorkflowStore.getState();
    const node = wf.nodes.find(n => n.id === parentNodeId);
    if (!node?.data.imageData) return;
    const label = mode === '3-view' ? '三视图' : '九视图';
    const count = mode === '3-view' ? 3 : 9;
    setMultiViewModal({ parentNodeId, mode, count, label });
  }, []);

  // BatchStrategySelector 确认后真正执行多视图生成
  const runMultiView = useCallback(async (
    parentNodeId: string, mode: '3-view' | '9-view', plan: BatchPlan,
  ) => {
    const mySeq = ++generationSeqRef.current;
    const wf = useWorkflowStore.getState();
    const node = wf.nodes.find(n => n.id === parentNodeId);
    if (!node?.data.imageData) return;
    const label = mode === '3-view' ? '三视图' : '九视图';
    const count = mode === '3-view' ? 3 : 9;
    const angleGuess = mode === '3-view'
      ? ['正面', '侧面', '背面']
      : ['0°', '45°', '90°', '135°', '180°', '225°', '270°', '315°', '顶视'];

    // #1 + #17: 预挂 pending 节点
    const pendingIds = wf.addPendingMultiViewNodes(parentNodeId, count, label, angleGuess);
    if (pendingIds[0]) setTimeout(() => workflowRef.current?.focusNode(pendingIds[0]), 60);

    setGenerationStatus('generating');
    try {
      const result = await multiViewAction({
        imageData: node.data.imageData,
        mode,
        batchMode: plan.mode,
      });
      if (mySeq !== generationSeqRef.current) {
        pendingIds.forEach(pid => useWorkflowStore.getState().removePendingNode(pid));
        return;
      }
      if (!result.success) {
        pendingIds.forEach(pid => useWorkflowStore.getState().failPendingNode(pid, result.error));
        setGenerationStatus('error');
        return;
      }
      const successViews = result.views.filter(v => v.imageData);
      if (successViews.length === 0) {
        pendingIds.forEach(pid => useWorkflowStore.getState().failPendingNode(pid, '无结果'));
        setGenerationStatus('error');
        return;
      }
      const settled = await Promise.allSettled(
        successViews.map(v => addGeneratedImage({
          projectId,
          prompt: `${label} - ${v.angle}`,
          imageData: v.imageData!, width: 1024, height: 1024, aspectRatio: '1:1',
          parentId: node.data.dbId as number,
          extraData: JSON.stringify({ operation: label, viewAngle: v.angle }),
          createdAt: new Date(),
        }))
      );
      // 把 pending 依次 resolve（按 successViews 顺序对 pendingIds）
      const wfNow = useWorkflowStore.getState();
      settled.forEach((r, i) => {
        const pid = pendingIds[i];
        if (!pid) return;
        if (r.status === 'fulfilled') {
          wfNow.resolvePendingNode(pid, r.value, successViews[i].imageData!);
        } else {
          wfNow.failPendingNode(pid, '写库失败');
        }
      });
      // 多余（pending > 实际返回）的占位干掉
      pendingIds.slice(successViews.length).forEach(pid => wfNow.removePendingNode(pid));

      setGenerationStatus('done');
      if (projectId) await recordUsage(projectId, 'generate', '1:1');
      // 自动 fitAll 以便看到新的一字排开
      setTimeout(() => workflowRef.current?.fitAll(0.25), 150);
    } catch (err) {
      if (mySeq !== generationSeqRef.current) return;
      console.error('[multi-view]', err);
      pendingIds.forEach(pid => useWorkflowStore.getState().failPendingNode(pid, '网络异常'));
      setGenerationStatus('error');
    }
  }, [projectId, setGenerationStatus]);

  /** Run a single-shot AI op against a parent node → produces a child node. */
  const handleRunAiOp = useCallback(async (parentNodeId: string, op: string, extra?: string) => {
    const mySeq = ++generationSeqRef.current;
    const wf = useWorkflowStore.getState();
    const node = wf.nodes.find(n => n.id === parentNodeId);
    if (!node?.data.imageData) return;

    const opLabelMap: Record<string, (e?: string) => string> = {
      'remove-bg': () => '移除背景',
      'replace-bg': (e) => `换景: ${(e || '').slice(0, 12)}`,
      'outpaint': (e) => `扩展: ${e}`,
      'erase': (e) => `擦除: ${(e || '').slice(0, 12)}`,
      'style': (e) => `风格: ${(e || '').slice(0, 12)}`,
    };
    const opLabel = (opLabelMap[op] || (() => op))(extra);

    // #1 + #17: pending 节点
    const pendingId = wf.addPendingChildNode(parentNodeId, op, opLabel);
    setTimeout(() => workflowRef.current?.focusNode(pendingId), 60);

    setGenerationStatus('generating');
    try {
      let result: { success: boolean; imageData?: string; error?: string } | null = null;
      if (op === 'remove-bg') {
        result = await backgroundAction({ imageData: node.data.imageData, action: 'remove' });
      } else if (op === 'replace-bg') {
        result = await backgroundAction({ imageData: node.data.imageData, action: 'replace', scenePrompt: extra || '' });
      } else if (op === 'outpaint') {
        result = await backgroundAction({
          imageData: node.data.imageData,
          action: 'outpaint',
          expandDirection: (extra as 'left' | 'right' | 'top' | 'bottom' | 'all') || 'all',
          aspectRatio: selectedAspectRatio,
        });
      } else if (op === 'erase') {
        result = await backgroundAction({ imageData: node.data.imageData, action: 'erase', erasePrompt: extra || '' });
      } else if (op === 'style') {
        result = await backgroundAction({ imageData: node.data.imageData, action: 'style', stylePrompt: extra || '' });
      }

      if (mySeq !== generationSeqRef.current) {
        useWorkflowStore.getState().removePendingNode(pendingId);
        return;
      }

      if (result?.success && result.imageData) {
        const dims = getImageDimensions(selectedAspectRatio);
        const imgId = await addGeneratedImage({
          projectId,
          prompt: opLabel,
          imageData: result.imageData,
          width: dims.width, height: dims.height, aspectRatio: selectedAspectRatio,
          parentId: node.data.dbId as number,
          extraData: JSON.stringify({ operation: opLabel }),
          createdAt: new Date(),
        });
        addStoreImage({
          id: imgId,
          projectId, prompt: opLabel,
          imageData: result.imageData,
          width: dims.width, height: dims.height, aspectRatio: selectedAspectRatio,
          parentId: node.data.dbId as number,
          createdAt: new Date(),
        });
        const wfNow = useWorkflowStore.getState();
        wfNow.resolvePendingNode(pendingId, imgId, result.imageData);
        wfNow.setSelectedNode(String(imgId));
        setTimeout(() => workflowRef.current?.focusNode(String(imgId)), 80);
        if (projectId) await recordUsage(projectId, 'generate', selectedAspectRatio);
        setGenerationStatus('done');
      } else {
        console.error('[ai-op]', op, result?.error);
        useWorkflowStore.getState().failPendingNode(pendingId, result?.error);
        setGenerationStatus('error');
      }
    } catch (err) {
      if (mySeq !== generationSeqRef.current) return;
      console.error('[ai-op]', op, err);
      useWorkflowStore.getState().failPendingNode(pendingId, '网络异常');
      setGenerationStatus('error');
    }
  }, [projectId, selectedAspectRatio, addStoreImage, setGenerationStatus]);

  const handleDeleteNode = useCallback((nodeId: string) => {
    useWorkflowStore.getState().removeNode(nodeId);
  }, []);

  /* 节点编辑模式下 SmartCanvas 保存回调 */
  const handleCanvasImageUpdate = useCallback(async (newImageData: string, opDesc?: string) => {
    const dims = getImageDimensions(selectedAspectRatio);
    const wf = useWorkflowStore.getState();
    const parentNode = wf.selectedNodeId ? wf.nodes.find(n => n.id === wf.selectedNodeId) : undefined;
    const pId = parentNode ? (parentNode.data.dbId as number) : null;
    const imgData = {
      projectId, prompt: opDesc || '语义编辑结果',
      imageData: newImageData,
      width: dims.width, height: dims.height,
      aspectRatio: selectedAspectRatio,
      parentId: pId,
      extraData: opDesc ? JSON.stringify({ operation: opDesc }) : null,
      createdAt: new Date(),
    };
    const imgId = await addGeneratedImage(imgData);
    addStoreImage({ ...imgData, id: imgId });
    // SmartCanvas 自己也会 addChildNode — 但会用 selectedNodeId 或最后节点作为父
    // 结束后选中新子节点，下次返回 graph 会聚焦它
    wf.setSelectedNode(String(imgId));
    return imgId;
  }, [projectId, selectedAspectRatio, addStoreImage]);

  const handleClosePanel = useCallback(() => {
    setActiveElement(null);
    setSelectedElement(null);
  }, [setSelectedElement]);

  const handleRegenerate = useCallback(() => {
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    if (lastUserMsg) {
      setAgentSteps([]);
      setGenerationStatus('idle');
      handleGenerate(lastUserMsg.content, lastUserMsg.images || []);
    }
  }, [messages, handleGenerate, setAgentSteps, setGenerationStatus]);

  // 右侧 panel tabs（不再包含 workflow — 网状图是主舞台）
  const panelTabs: PanelTab[] = useMemo(() => [
    { id: 'layers',     label: '图层',   icon: TabIcons.layers,     content: <div className="ps-adapt" style={{ height: '100%', overflow: 'auto' }}><LayerTree /></div> },
    { id: 'history',    label: '历史',   icon: TabIcons.history,    content: <PSHistoryPanel /> },
    { id: 'properties', label: '属性',   icon: TabIcons.properties, content: <PSPropertiesPanel /> },
    { id: 'generate',   label: '生成',   icon: TabIcons.generate,   content: (
      <div className="ps-adapt" style={{ height: '100%', overflow: 'auto' }}>
        <PSGeneratePanel
          projectId={projectId}
          onSubmit={(p, imgs) => handleGenerate(p, imgs)}
          sourceImage={generatedImages[0]?.imageData || null}
          disabled={isProcessing}
        />
      </div>
    )},
    { id: 'agent',      label: 'AI',     icon: TabIcons.generate,   content: <div className="ps-adapt" style={{ height: '100%', overflow: 'auto' }}><AgentPanel onRegenerate={handleRegenerate} /></div> },
    { id: 'brand',      label: '品牌',   icon: TabIcons.brand,      content: <div className="ps-adapt"><PSBrandPanel projectId={projectId} /></div> },
    { id: 'version',    label: '版本',   icon: TabIcons.version,    content: <div className="ps-adapt"><PSVersionPanel projectId={projectId} /></div> },
  ], [projectId, handleGenerate, handleRegenerate, generatedImages, isProcessing]);

  if (isNaN(projectId)) return null;

  return (
    <PSMobileGate>
    <PSShell>
      <PSMenuBar projectId={projectId} />
      <PSOptionsBar />

      {/* 主工作区 */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <PSToolPalette />

        {/* 中央画布区 */}
        <div style={{
          flex: 1,
          position: 'relative',
          background: 'var(--ps-bg-canvas)',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
        }}>
          {/* 顶部标签：当前 stage */}
          <StageHeader
            stage={stage}
            nodeCount={generatedImages.length}
            onBack={handleExitNodeEdit}
          />

          {/* 画布主体 */}
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            {stage === 'node-edit' && canvasMode === 'smart' && !!canvasImage ? (
              <>
                <SmartCanvas projectId={projectId} onImageUpdate={handleCanvasImageUpdate} />
                {activeElement && (
                  <ElementActionPanel projectId={projectId} element={activeElement} onClose={handleClosePanel} />
                )}
              </>
            ) : generatedImages.length === 0 && !isProcessing ? (
              <EmptyGraph />
            ) : isProcessing && generatedImages.length === 0 ? (
              <BusyState />
            ) : (
              <WorkflowCanvas
                ref={workflowRef}
                projectId={projectId}
                dark
                hideTopToolbar
                onNodeDoubleClick={handleEnterNodeEdit}
                onNodeContextMenu={handleNodeContextMenu}
              />
            )}

            {/* Compare strip — 选中 2+ 节点时悬浮在画布右上 */}
            {stage === 'graph' && compareSet.size >= 2 && (
              <CompareStrip
                nodeIds={Array.from(compareSet)}
                onClose={() => setCompareSet(new Set())}
                onRemove={(id) => setCompareSet(prev => { const n = new Set(prev); n.delete(id); return n; })}
              />
            )}
          </div>

          {/* 底部：节点动作栏（仅在 graph 模式下显示） */}
          {stage === 'graph' && (
            <PSNodeActionBar
              onEnterNodeEdit={handleEnterNodeEdit}
              onPromptSubmit={handlePromptSubmit}
              onMultiView={handleMultiView}
              onRunAiOp={handleRunAiOp}
              onDeleteNode={handleDeleteNode}
              busy={isProcessing}
            />
          )}
        </div>

        <PSPanelDock tabs={panelTabs} />
      </div>

      <PSStatusBar />

      {/* 右键菜单 */}
      <PSNodeContextMenu
        anchor={ctxMenu}
        onClose={() => setCtxMenu(null)}
        onEnterEdit={handleEnterNodeEdit}
        onCompareToggle={handleCompareToggle}
      />

      {/* 导出面板（模态） */}
      <ExportPanel />

      {/* 多视图策略选择器（模态）— 用户点「三视/九视」按钮后弹出,选完才真正生成 */}
      {multiViewModal && (
        <BatchStrategySelector
          count={multiViewModal.count}
          title={`${multiViewModal.label} · 选择生成策略`}
          defaultMode="auto"
          onCancel={() => setMultiViewModal(null)}
          onConfirm={(plan) => {
            const m = multiViewModal;
            setMultiViewModal(null);
            runMultiView(m.parentNodeId, m.mode, plan);
          }}
        />
      )}
    </PSShell>
    </PSMobileGate>
  );
}

/* 节点对比条 — 最多 4 个 */
function CompareStrip({ nodeIds, onClose, onRemove }: {
  nodeIds: string[];
  onClose: () => void;
  onRemove: (id: string) => void;
}) {
  const nodes = useWorkflowStore(s => s.nodes);
  const items = nodeIds.map(id => nodes.find(n => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
  return (
    <div style={{
      position: 'absolute', top: 12, right: 12, zIndex: 30,
      display: 'flex', gap: 6, padding: 6, borderRadius: 4,
      background: 'rgba(29,29,29,0.96)',
      border: '1px solid var(--ps-border)',
      boxShadow: '0 6px 22px rgba(0,0,0,0.5)',
      maxWidth: 'calc(100% - 24px)',
    }}>
      {items.map(n => (
        <div key={n.id} style={{ position: 'relative' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={n.data.imageData}
            alt=""
            style={{
              width: 140, height: 140, objectFit: 'cover',
              borderRadius: 3, border: '1px solid var(--ps-border-soft)',
            }}
          />
          <div style={{
            position: 'absolute', bottom: 4, left: 4, right: 4,
            padding: '2px 6px', borderRadius: 2,
            background: 'rgba(0,0,0,0.65)', color: '#fff',
            fontSize: 10, fontWeight: 600,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {n.data.label}
          </div>
          <button
            onClick={() => onRemove(n.id)}
            title="移除"
            style={{
              position: 'absolute', top: -6, right: -6,
              width: 18, height: 18, borderRadius: 999,
              background: 'var(--ps-danger)', color: '#fff',
              border: '2px solid var(--ps-bg-panel-header)', cursor: 'pointer',
              fontSize: 10, lineHeight: '14px', padding: 0,
            }}
          >×</button>
        </div>
      ))}
      <button
        className="ps-btn"
        onClick={onClose}
        style={{ alignSelf: 'stretch', padding: '0 12px' }}
        title="关闭对比"
      >
        关闭
      </button>
    </div>
  );
}

/* ─── Helpers ─────────────────────────────── */

function StageHeader({ stage, nodeCount, onBack }: {
  stage: Stage; nodeCount: number; onBack: () => void;
}) {
  if (stage === 'node-edit') {
    return (
      <div style={{
        height: 32, flexShrink: 0,
        display: 'flex', alignItems: 'center',
        padding: '0 10px', gap: 8,
        background: 'var(--ps-bg-panel-header)',
        borderBottom: '1px solid var(--ps-border)',
        color: 'var(--ps-text-primary)', fontSize: 11,
        userSelect: 'none',
      }}>
        <button
          className="ps-btn"
          onClick={onBack}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
          title="返回网状画布（Esc）"
        >
          <ChevronLeft size={12} />
          返回网状画布
        </button>
        <span style={{ color: 'var(--ps-text-secondary)', marginLeft: 8 }}>
          单图编辑模式 · 编辑结果将作为当前节点的子节点挂在网状图右侧
        </span>
      </div>
    );
  }
  return (
    <div style={{
      height: 32, flexShrink: 0,
      display: 'flex', alignItems: 'center',
      padding: '0 10px', gap: 8,
      background: 'var(--ps-bg-panel-header)',
      borderBottom: '1px solid var(--ps-border)',
      color: 'var(--ps-text-primary)', fontSize: 11,
      userSelect: 'none',
    }}>
      <Network size={12} color="var(--ps-accent)" />
      <span style={{ fontWeight: 600 }}>网状画布（N8N 式）</span>
      <span style={{ color: 'var(--ps-text-muted)', marginLeft: 8 }}>
        · 每个节点是一张图，向右生成子节点 · 双击节点进入单图编辑 · 共 {nodeCount} 张
      </span>
    </div>
  );
}

function EmptyGraph() {
  return (
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      color: 'var(--ps-text-muted)',
      userSelect: 'none', gap: 18,
      position: 'relative',
    }}>
      <div style={{
        width: 84, height: 84, borderRadius: 18,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(135deg, rgba(99,102,241,0.18), rgba(168,85,247,0.10))',
        border: '1px solid rgba(99,102,241,0.35)',
        boxShadow: '0 8px 32px rgba(99,102,241,0.18)',
      }}>
        <Network size={40} color="var(--ps-accent)" />
      </div>

      <div style={{ textAlign: 'center', maxWidth: 420 }}>
        <p style={{ fontSize: 17, color: 'var(--ps-text-primary)', fontWeight: 700, letterSpacing: -0.2 }}>
          这是一张空画布
        </p>
        <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)', marginTop: 8, lineHeight: 1.7 }}>
          在<strong style={{ color: 'var(--ps-accent)' }}>右侧「生成」面板</strong>描述你想生成的画面 ——
          AI 出图后会成为<strong style={{ color: 'var(--ps-text-primary)' }}>首个节点</strong>，
          之后每次修改都会在右侧挂一个子节点，形成 N8N 式的创作脉络。
        </p>
      </div>

      {/* 脉冲箭头 — 引导视线到右侧「生成」面板 */}
      <div style={{
        position: 'absolute', right: 24, top: '50%',
        transform: 'translateY(-50%)',
        display: 'flex', alignItems: 'center', gap: 8,
        animation: 'empty-graph-pulse 1.6s ease-in-out infinite',
        pointerEvents: 'none',
      }}>
        <span style={{
          fontSize: 11, fontWeight: 600,
          color: 'var(--ps-accent)',
          padding: '4px 10px', borderRadius: 12,
          background: 'rgba(99,102,241,0.14)',
          border: '1px solid rgba(99,102,241,0.35)',
          whiteSpace: 'nowrap',
        }}>
          在右侧「生成」面板输入提示词
        </span>
        <ArrowRight size={20} color="var(--ps-accent)" />
      </div>

      <style>{`
        @keyframes empty-graph-pulse {
          0%, 100% { transform: translate(0, -50%); opacity: 0.85; }
          50% { transform: translate(8px, -50%); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function BusyState() {
  return (
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      color: 'var(--ps-text-muted)', gap: 12,
    }}>
      <Loader2 size={36} className="anim-spin" color="var(--ps-accent)" />
      <p style={{ fontSize: 13, color: 'var(--ps-text-primary)', fontWeight: 600 }}>
        <Sparkles size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
        AI 正在生成首个节点…
      </p>
    </div>
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
