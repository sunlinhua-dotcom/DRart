'use client';

// ============================================
// useGenerateImage hook (P2-20)
// 把原 ProjectPage.handleGenerate 的 145 行业务逻辑收拢到一个 hook：
//   - 拼最终 prompt（category 前缀 / tag 增强 / 项目记忆）
//   - 解析父节点 → 挂 pending 幽灵节点 → 镜头跟随
//   - 调 generateImageAction
//   - 写库 + 更新 store + workflow + 缩略图 + 用量打点
//   - sequence-number guard 拦截"后到覆盖先到"（P0-4）
//
// 调用方只需 const { handleGenerate, workflowRef } = useGenerateImage(projectId)
// ============================================

import { useCallback, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/lib/store';
import { useWorkflowStore } from '@/lib/workflow-store';
import { createAgentSteps, enhancePromptWithTag, getImageDimensions } from '@/lib/api';
import { generateImageAction } from '@/app/actions/generate';
import {
  addMessage,
  addGeneratedImage,
  autoExtractMemories,
  buildProjectContext,
  recordUsage,
  updateProjectThumbnail,
  getProject,
} from '@/app/actions/db-actions';
import type { WorkflowCanvasHandle } from '@/components/WorkflowCanvas';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export type GenerateFn = (
  prompt: string,
  images: string[],
  tag?: string | null,
  explicitParentNodeId?: string,
) => Promise<void>;

export interface UseGenerateImageReturn {
  handleGenerate: GenerateFn;
  workflowRef: React.MutableRefObject<WorkflowCanvasHandle | null>;
  /** sequence-number guard — page 里的其他 handler（multi-view / ai-op）也要共用同一计数器 */
  generationSeqRef: React.MutableRefObject<number>;
}

export function useGenerateImage(projectId: number): UseGenerateImageReturn {
  /** sequence-number guard 防止连续生成的后到请求覆盖先到（P0-4） */
  const generationSeqRef = useRef(0);
  const workflowRef = useRef<WorkflowCanvasHandle | null>(null);

  const {
    addStoreMessage, setAgentSteps, setGenerationStatus, updateAgentStep,
    addStoreImage, setCanvasImage,
    selectedTag, selectedAspectRatio, selectedImageSize, selectedImageModel,
    categoryStylePrefix, generationStatus,
  } = useAppStore(useShallow(s => ({
    addStoreMessage: s.addMessage,
    setAgentSteps: s.setAgentSteps,
    setGenerationStatus: s.setGenerationStatus,
    updateAgentStep: s.updateAgentStep,
    addStoreImage: s.addGeneratedImage,
    setCanvasImage: s.setCanvasImage,
    selectedTag: s.selectedTag,
    selectedAspectRatio: s.selectedAspectRatio,
    selectedImageSize: s.selectedImageSize,
    selectedImageModel: s.selectedImageModel,
    categoryStylePrefix: s.categoryStylePrefix,
    generationStatus: s.generationStatus,
  })));

  const handleGenerate = useCallback<GenerateFn>(async (
    prompt, images, tag, explicitParentNodeId,
  ) => {
    if (generationStatus === 'generating' || generationStatus === 'thinking') return;

    const mySeq = ++generationSeqRef.current;

    const userMsg = {
      projectId, role: 'user' as const,
      content: prompt,
      images: images.length > 0 ? images : undefined,
      createdAt: new Date(),
    };
    addStoreMessage(userMsg);
    await addMessage(userMsg);

    const steps = createAgentSteps(prompt, images.length > 0);
    setAgentSteps(steps);
    setGenerationStatus('thinking');

    for (let i = 0; i < steps.length - 1; i++) {
      updateAgentStep(i, { status: 'loading' });
      await sleep(600 + Math.random() * 400);
      updateAgentStep(i, { status: 'done' });
    }

    const lastIdx = steps.length - 1;
    updateAgentStep(lastIdx, { status: 'loading' });
    setGenerationStatus('generating');

    const enhancedPrompt = categoryStylePrefix
      ? `${categoryStylePrefix}\n\n${prompt}`
      : enhancePromptWithTag(prompt, tag ?? selectedTag);
    const ratio = selectedAspectRatio;
    const dims = getImageDimensions(ratio);

    const memoryContext = await buildProjectContext(projectId);
    const finalPrompt = memoryContext
      ? `${memoryContext}\n\n---\n\n${enhancedPrompt}`
      : enhancedPrompt;

    // 解析父节点：显式 > selected > last
    const wf = useWorkflowStore.getState();
    const parentNodeId = explicitParentNodeId
      ?? wf.selectedNodeId
      ?? (wf.nodes.length > 0 ? wf.nodes[wf.nodes.length - 1].id : undefined);
    const parentNode = parentNodeId ? wf.nodes.find(n => n.id === parentNodeId) : undefined;

    // 没传 image 但有父节点 → 父节点的图当参考
    const effectiveRefs = images.length > 0
      ? images
      : parentNode?.data.imageData ? [parentNode.data.imageData] : undefined;

    // 先挂 pending 幽灵节点 + 镜头跟随
    const label = prompt.slice(0, 18) || '生成';
    const edgeOp = '修改';
    let pendingId: string | null = null;
    if (parentNodeId) {
      pendingId = wf.addPendingChildNode(parentNodeId, edgeOp, label);
      setTimeout(() => pendingId && workflowRef.current?.focusNode(pendingId), 60);
    }

    try {
      const result = await generateImageAction({
        prompt: finalPrompt,
        referenceImages: effectiveRefs,
        aspectRatio: ratio,
        imageSize: selectedImageSize,
        model: selectedImageModel,
      });

      // 只接受最新的 seq（P0-4）
      if (mySeq !== generationSeqRef.current) {
        if (pendingId) useWorkflowStore.getState().removePendingNode(pendingId);
        return;
      }

      if (result.success && result.imageData) {
        updateAgentStep(lastIdx, { status: 'done' });
        setGenerationStatus('done');

        const imgData = {
          projectId, prompt,
          imageData: result.imageData,
          width: dims.width, height: dims.height, aspectRatio: ratio,
          parentId: (parentNode?.data.dbId as number | undefined) ?? null,
          createdAt: new Date(),
        };
        const imgId = await addGeneratedImage(imgData);
        addStoreImage({ ...imgData, id: imgId });

        const wfState = useWorkflowStore.getState();
        if (pendingId) {
          wfState.resolvePendingNode(pendingId, imgId, result.imageData);
        } else if (wfState.nodes.length === 0 || !parentNodeId) {
          wfState.addSourceNode(imgId, result.imageData, label || '首次生成');
        } else {
          wfState.addChildNode(imgId, parentNodeId, result.imageData, edgeOp, label);
        }
        wfState.setSelectedNode(String(imgId));
        setTimeout(() => workflowRef.current?.focusNode(String(imgId)), 80);

        setCanvasImage(result.imageData);

        const fallbackBanner = result.fallbackReason ? `⚠️ ${result.fallbackReason}\n\n` : '';
        const aiMsg = {
          projectId, role: 'assistant' as const,
          content: fallbackBanner + (result.textResponse || `已生成子节点（${ratio}）`),
          createdAt: new Date(),
        };
        addStoreMessage(aiMsg);
        await addMessage(aiMsg);

        await autoExtractMemories(projectId, prompt, result.textResponse || '');
        await recordUsage(projectId, 'generate', ratio);

        try {
          const proj = await getProject(projectId);
          if (proj && !proj.thumbnail) await updateProjectThumbnail(projectId, result.imageData);
        } catch { /* non-critical */ }
      } else {
        updateAgentStep(lastIdx, { status: 'error' });
        setGenerationStatus('error');
        if (pendingId) useWorkflowStore.getState().failPendingNode(pendingId, result.error);
        addStoreMessage({
          projectId, role: 'assistant',
          content: `生成遇到问题：${result.error || '未知错误'}`,
          createdAt: new Date(),
        });
      }
    } catch (err) {
      if (mySeq !== generationSeqRef.current) return;
      updateAgentStep(lastIdx, { status: 'error' });
      setGenerationStatus('error');
      if (pendingId) useWorkflowStore.getState().failPendingNode(pendingId, '网络异常');
      addStoreMessage({
        projectId, role: 'assistant',
        content: `生成出错：${err instanceof Error ? err.message : '网络异常'}`,
        createdAt: new Date(),
      });
    }
  }, [
    projectId, generationStatus, selectedTag, selectedAspectRatio, selectedImageSize,
    selectedImageModel, categoryStylePrefix, addStoreMessage, setAgentSteps,
    setGenerationStatus, updateAgentStep, addStoreImage, setCanvasImage,
  ]);

  return { handleGenerate, workflowRef, generationSeqRef };
}
