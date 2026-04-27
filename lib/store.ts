import { create } from 'zustand';
import type { Project, ChatMessage, GeneratedImage, AgentStep } from './db';
import type { IdentifiedObject } from '@/app/actions/identify-object';

// ============================================
// DIGIREPUB SUPERART 全局状态管理 (Zustand)
// ============================================

export type GenerationStatus = 'idle' | 'thinking' | 'generating' | 'done' | 'error';
export type RecognitionStatus = 'idle' | 'thinking' | 'done' | 'error';
export type CanvasMode = 'view' | 'smart' | 'workflow';

// Photoshop 工具面板
export type PsTool =
  | 'move'      // V  选择/拖拽
  | 'mark'      // M  语义标记（本项目核心）
  | 'magic'     // W  元素识别
  | 'crop'      // C  Outpaint / 画布扩展
  | 'eraser'    // E  智能擦除
  | 'text'      // T  文字层
  | 'hand'      // H  平移
  | 'zoom';     // Z  缩放

// Canvas Overlay 数据结构（Logo/素材叠加层）
export interface CanvasOverlay {
  id: string;
  type: 'logo' | 'sticker' | 'element';
  imageData: string;        // base64
  rx: number; ry: number;   // 相对于画布的百分比坐标 (0~1)
  rw: number; rh: number;   // 相对尺寸 (0~1)
  rotation: number;
  label: string;
  visible: boolean;
}

// TextOverlay 数据结构（可编辑文字层）
export interface TextOverlay {
  id: string;
  text: string;
  rx: number; ry: number;   // 相对于画布的百分比坐标 (0~1)
  rw: number; rh: number;   // 相对尺寸 (0~1)
  fontSize: number;         // 相对字号（图片高度的百分比）
  color: string;
  fontWeight: 'normal' | 'bold';
  textAlign: 'left' | 'center' | 'right';
  visible: boolean;
  editing: boolean;         // 是否处于编辑模式
}

// Mark Pin 数据结构
// v2: 支持两种模式
//  - 点选 (point): 仅 rx/ry，配 SAM 精分割
//  - 框选 (region): rx/ry 为左上角，regionRx2/regionRy2 为右下角，构成矩形选区
export interface MarkPin {
  id: string;
  rx: number;
  ry: number;
  /** 框选模式下的右下角（与 rx/ry 构成矩形）。点选模式下不设。 */
  regionRx2?: number;
  regionRy2?: number;
  instruction: string;
  positionDesc: string;
  referenceImage?: string;
  identifiedObject?: IdentifiedObject;
  identifying?: boolean;
  maskData?: Uint8Array;
  maskWidth?: number;
  maskHeight?: number;
  maskGenerating?: boolean;
  useSAM: boolean;
}

/** Pin 是否为框选（region）模式 */
export function isRegionPin(p: MarkPin): boolean {
  return p.regionRx2 !== undefined && p.regionRy2 !== undefined;
}

export interface DetectedElement {
  id: string;
  label: string;
  labelEn: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
  color: string;
}

interface AppState {
  // 当前导航
  currentPage: 'home' | 'projects' | 'brand' | 'settings';
  setCurrentPage: (page: AppState['currentPage']) => void;

  // 项目列表
  projects: Project[];
  setProjects: (projects: Project[]) => void;

  // 当前项目
  currentProject: Project | null;
  setCurrentProject: (project: Project | null) => void;

  // 聊天消息
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[]) => void;
  addMessage: (message: ChatMessage) => void;

  // 生成的图片
  generatedImages: GeneratedImage[];
  setGeneratedImages: (images: GeneratedImage[]) => void;
  addGeneratedImage: (image: GeneratedImage) => void;

  // 生成状态
  generationStatus: GenerationStatus;
  setGenerationStatus: (status: GenerationStatus) => void;

  // Agent 步骤追踪
  agentSteps: AgentStep[];
  setAgentSteps: (steps: AgentStep[]) => void;
  updateAgentStep: (index: number, step: Partial<AgentStep>) => void;

  // Prompt 相关
  currentPrompt: string;
  setCurrentPrompt: (prompt: string) => void;
  selectedTag: string | null;
  setSelectedTag: (tag: string | null) => void;

  // 比例选择
  selectedAspectRatio: string;
  setSelectedAspectRatio: (ratio: string) => void;

  // 分辨率选择
  selectedImageSize: string;
  setSelectedImageSize: (size: string) => void;

  // 生图模型选择（gemini-image 默认 / gpt-image-2 备选）
  selectedImageModel: 'gemini-image' | 'gpt-image-2';
  setSelectedImageModel: (m: 'gemini-image' | 'gpt-image-2') => void;

  // 语言（i18n）
  locale: 'zh-CN' | 'en';
  setLocale: (l: 'zh-CN' | 'en') => void;

  // 品类风格前缀（由 QuickTags 设置，自动注入到生图 prompt）
  categoryStylePrefix: string;
  setCategoryStylePrefix: (prefix: string) => void;

  // 附件
  attachedImages: string[];
  setAttachedImages: (images: string[]) => void;
  addAttachedImage: (image: string) => void;
  removeAttachedImage: (index: number) => void;
  clearAttachedImages: () => void;

  // 项目搜索
  projectSearchQuery: string;
  setProjectSearchQuery: (query: string) => void;

  // 导出面板
  showExportPanel: boolean;
  setShowExportPanel: (show: boolean) => void;

  // Photoshop 工具 & 面板 tab
  activeTool: PsTool;
  setActiveTool: (tool: PsTool) => void;
  activePanelTab: string;               // 右侧面板当前 tab id
  setActivePanelTab: (tab: string) => void;
  leftDockCollapsed: boolean;
  setLeftDockCollapsed: (c: boolean) => void;
  rightDockCollapsed: boolean;
  setRightDockCollapsed: (c: boolean) => void;

  // ============================================
  // 智能画布（Smart Canvas）核心状态
  // ============================================
  canvasMode: CanvasMode;
  setCanvasMode: (mode: CanvasMode) => void;

  canvasImage: string | null;
  setCanvasImage: (img: string | null) => void;

  recognitionStatus: RecognitionStatus;
  setRecognitionStatus: (status: RecognitionStatus) => void;

  detectedElements: DetectedElement[];
  setDetectedElements: (elements: DetectedElement[]) => void;

  selectedElement: DetectedElement | null;
  setSelectedElement: (element: DetectedElement | null) => void;

  inpaintStatus: GenerationStatus;
  setInpaintStatus: (status: GenerationStatus) => void;

  inpaintHistory: string[];
  pushInpaintHistory: (img: string) => void;
  popInpaintHistory: () => void;

  // ============================================
  // Mark Pin 状态（从 SmartCanvas 提升）
  // ============================================
  markPins: MarkPin[];
  setMarkPins: (pins: MarkPin[] | ((prev: MarkPin[]) => MarkPin[])) => void;
  updateMarkPin: (id: string, changes: Partial<MarkPin>) => void;
  removeMarkPin: (id: string) => void;
  clearMarkPins: () => void;
  activePin: string | null;
  setActivePin: (id: string | null | ((prev: string | null) => string | null)) => void;
  showMarkPanel: boolean;
  setShowMarkPanel: (show: boolean) => void;
  markMode: boolean;
  setMarkMode: (mode: boolean | ((prev: boolean) => boolean)) => void;
  /**
   * P1-17: markActions 已迁移至 React Context（components/MarkActionsContext.tsx）
   * 这里只保留 type alias 给老消费者引用 type，不再放函数引用进 store
   */

  // ============================================
  // Canvas Overlay（Logo/素材叠加层）
  // ============================================
  canvasOverlays: CanvasOverlay[];
  addCanvasOverlay: (overlay: CanvasOverlay) => void;
  updateCanvasOverlay: (id: string, changes: Partial<CanvasOverlay>) => void;
  removeCanvasOverlay: (id: string) => void;
  clearCanvasOverlays: () => void;
  activeOverlay: string | null;
  setActiveOverlay: (id: string | null) => void;

  // ============================================
  // TextOverlay（可编辑文字层）
  // ============================================
  textOverlays: TextOverlay[];
  setTextOverlays: (overlays: TextOverlay[]) => void;
  addTextOverlay: (overlay: TextOverlay) => void;
  updateTextOverlay: (id: string, changes: Partial<TextOverlay>) => void;
  removeTextOverlay: (id: string) => void;
  clearTextOverlays: () => void;
  activeTextOverlay: string | null;
  setActiveTextOverlay: (id: string | null) => void;

  // P0-6: 切换项目时清理所有画布相关状态
  resetProjectScopedState: () => void;
}

const ELEMENT_COLORS = [
  'rgba(255,103,35,0.35)',
  'rgba(0,101,143,0.35)',
  'rgba(48,209,88,0.35)',
  'rgba(175,82,222,0.35)',
  'rgba(255,214,10,0.35)',
  'rgba(255,69,58,0.35)',
  'rgba(90,200,250,0.35)',
];

export { ELEMENT_COLORS };

export const useAppStore = create<AppState>((set) => ({
  currentPage: 'home',
  setCurrentPage: (page) => set({ currentPage: page }),

  projects: [],
  setProjects: (projects) => set({ projects }),

  currentProject: null,
  setCurrentProject: (project) => set({ currentProject: project }),

  messages: [],
  setMessages: (messages) => set({ messages }),
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),

  generatedImages: [],
  setGeneratedImages: (images) => set({ generatedImages: images }),
  addGeneratedImage: (image) => set((state) => ({
    generatedImages: [image, ...state.generatedImages],
  })),

  generationStatus: 'idle',
  setGenerationStatus: (status) => set({ generationStatus: status }),

  agentSteps: [],
  setAgentSteps: (steps) => set({ agentSteps: steps }),
  updateAgentStep: (index, step) => set((state) => {
    const newSteps = [...state.agentSteps];
    if (newSteps[index]) {
      newSteps[index] = { ...newSteps[index], ...step };
    }
    return { agentSteps: newSteps };
  }),

  currentPrompt: '',
  setCurrentPrompt: (prompt) => set({ currentPrompt: prompt }),
  selectedTag: null,
  setSelectedTag: (tag) => set({ selectedTag: tag }),

  // 比例选择
  selectedAspectRatio: '1:1',
  setSelectedAspectRatio: (ratio) => set({ selectedAspectRatio: ratio }),

  // 分辨率选择（默认 1K）
  selectedImageSize: '1K',
  setSelectedImageSize: (size) => set({ selectedImageSize: size }),

  // 生图模型（默认 Gemini Nano Banana 2）
  selectedImageModel: 'gemini-image',
  setSelectedImageModel: (m) => set({ selectedImageModel: m }),

  // 语言（默认中文）
  locale: 'zh-CN',
  setLocale: (l) => set({ locale: l }),

  // 品类风格前缀
  categoryStylePrefix: '',
  setCategoryStylePrefix: (prefix) => set({ categoryStylePrefix: prefix }),

  // 附件
  attachedImages: [],
  setAttachedImages: (images) => set({ attachedImages: images }),
  addAttachedImage: (image) => set((state) => ({
    attachedImages: [...state.attachedImages, image],
  })),
  removeAttachedImage: (index) => set((state) => ({
    attachedImages: state.attachedImages.filter((_, i) => i !== index),
  })),
  clearAttachedImages: () => set({ attachedImages: [] }),

  // 项目搜索
  projectSearchQuery: '',
  setProjectSearchQuery: (query) => set({ projectSearchQuery: query }),

  // 导出面板
  showExportPanel: false,
  setShowExportPanel: (show) => set({ showExportPanel: show }),

  // Photoshop 工具 & 面板
  activeTool: 'mark',
  setActiveTool: (tool) => set({ activeTool: tool }),
  activePanelTab: 'layers',
  setActivePanelTab: (tab) => set({ activePanelTab: tab }),
  leftDockCollapsed: false,
  setLeftDockCollapsed: (c) => set({ leftDockCollapsed: c }),
  rightDockCollapsed: false,
  setRightDockCollapsed: (c) => set({ rightDockCollapsed: c }),

  // === 智能画布 ===
  canvasMode: 'view',
  setCanvasMode: (mode) => set({ canvasMode: mode }),

  canvasImage: null,
  setCanvasImage: (img) => set({ canvasImage: img }),

  recognitionStatus: 'idle',
  setRecognitionStatus: (status) => set({ recognitionStatus: status }),

  detectedElements: [],
  setDetectedElements: (elements) => set({ detectedElements: elements }),

  selectedElement: null,
  setSelectedElement: (element) => set({ selectedElement: element }),

  inpaintStatus: 'idle',
  setInpaintStatus: (status) => set({ inpaintStatus: status }),

  // P0-7: inpaintHistory 上限从 10 降到 5（每张 base64 3-4MB，5 张已足够 undo）
  inpaintHistory: [],
  pushInpaintHistory: (img) => set((state) => ({
    inpaintHistory: [img, ...state.inpaintHistory.slice(0, 4)],
  })),
  popInpaintHistory: () => set((state) => {
    const [, ...rest] = state.inpaintHistory;
    return {
      inpaintHistory: rest,
      canvasImage: rest[0] || state.canvasImage,
    };
  }),

  // === Mark Pin ===
  markPins: [],
  setMarkPins: (pinsOrFn) => set((state) => ({
    markPins: typeof pinsOrFn === 'function' ? pinsOrFn(state.markPins) : pinsOrFn,
  })),
  updateMarkPin: (id, changes) => set((state) => ({
    markPins: state.markPins.map(p => p.id === id ? { ...p, ...changes } : p),
  })),
  removeMarkPin: (id) => set((state) => ({
    markPins: state.markPins.filter(p => p.id !== id),
    activePin: state.activePin === id ? null : state.activePin,
  })),
  clearMarkPins: () => set({ markPins: [], activePin: null }),
  activePin: null,
  setActivePin: (idOrFn) => set((state) => ({
    activePin: typeof idOrFn === 'function' ? idOrFn(state.activePin) : idOrFn,
  })),
  showMarkPanel: false,
  setShowMarkPanel: (show) => set({ showMarkPanel: show }),
  markMode: false,
  setMarkMode: (modeOrFn) => set((state) => ({
    markMode: typeof modeOrFn === 'function' ? modeOrFn(state.markMode) : modeOrFn,
  })),
  // markActions 已迁移到 components/MarkActionsContext.tsx (P1-17)

  // Canvas Overlay
  canvasOverlays: [],
  addCanvasOverlay: (overlay) => set((state) => ({
    canvasOverlays: [...state.canvasOverlays, overlay],
  })),
  updateCanvasOverlay: (id, changes) => set((state) => ({
    canvasOverlays: state.canvasOverlays.map(o => o.id === id ? { ...o, ...changes } : o),
  })),
  removeCanvasOverlay: (id) => set((state) => ({
    canvasOverlays: state.canvasOverlays.filter(o => o.id !== id),
    activeOverlay: state.activeOverlay === id ? null : state.activeOverlay,
  })),
  clearCanvasOverlays: () => set({ canvasOverlays: [], activeOverlay: null }),
  activeOverlay: null,
  setActiveOverlay: (id) => set({ activeOverlay: id }),

  // TextOverlay
  textOverlays: [],
  setTextOverlays: (overlays) => set({ textOverlays: overlays }),
  addTextOverlay: (overlay) => set((state) => ({
    textOverlays: [...state.textOverlays, overlay],
  })),
  updateTextOverlay: (id, changes) => set((state) => ({
    textOverlays: state.textOverlays.map(t => t.id === id ? { ...t, ...changes } : t),
  })),
  removeTextOverlay: (id) => set((state) => ({
    textOverlays: state.textOverlays.filter(t => t.id !== id),
    activeTextOverlay: state.activeTextOverlay === id ? null : state.activeTextOverlay,
  })),
  clearTextOverlays: () => set({ textOverlays: [], activeTextOverlay: null }),
  activeTextOverlay: null,
  setActiveTextOverlay: (id) => set({ activeTextOverlay: id }),

  // P0-6: 离开项目时彻底清掉画布/标记/overlay/历史，避免跨项目状态泄漏
  // P1-2 续:reviewer 发现 currentProject / selectedTag / aspect ratio / model / category prefix 也会跨用户残留,补回
  resetProjectScopedState: () => set({
    currentProject: null,
    messages: [],
    generatedImages: [],
    agentSteps: [],
    currentPrompt: '',
    attachedImages: [],
    canvasImage: null,
    canvasMode: 'view',
    recognitionStatus: 'idle',
    detectedElements: [],
    selectedElement: null,
    inpaintStatus: 'idle',
    inpaintHistory: [],
    markPins: [],
    activePin: null,
    showMarkPanel: false,
    markMode: false,
    canvasOverlays: [],
    activeOverlay: null,
    textOverlays: [],
    activeTextOverlay: null,
    generationStatus: 'idle',
    selectedTag: null,
    selectedAspectRatio: '1:1',
    categoryStylePrefix: '',
    // 不重置 selectedImageModel — 这是用户长期偏好,跨项目也保留
  }),
}));

// dev: 暴露 store 到 window 方便控制台调试
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as unknown as { __appStore?: unknown }).__appStore = useAppStore;
}