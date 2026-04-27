// ============================================
// 数据库类型定义（纯类型文件，客户端安全）
// ============================================

export interface Project {
  id?: number;
  userId?: string;
  title: string;
  thumbnail?: string;
  toneMd?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface GeneratedImage {
  id?: number;
  projectId: number;
  prompt: string;
  imageData: string;
  width: number;
  height: number;
  aspectRatio: string;
  parentId?: number | null;
  extraData?: string | null;
  estimatedBytes?: number;
  createdAt: Date;
}

export interface ChatMessage {
  id?: number;
  projectId: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  images?: string[];
  agentSteps?: AgentStep[];
  createdAt: Date;
}

export interface AgentStep {
  label: string;
  status: 'pending' | 'loading' | 'done' | 'error';
  detail?: string;
}

export type MemoryCategory = 'preference' | 'style' | 'context' | 'edit_history' | 'instruction';

export interface ProjectMemory {
  id?: number;
  projectId: number;
  category: MemoryCategory;
  key: string;
  content: string;
  importance: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UsageRecord {
  id?: number;
  projectId: number;
  action: 'generate' | 'inpaint' | 'mark_edit';
  model: string;
  imageSize: string;
  aspectRatio: string;
  costUsd: number;
  createdAt: Date;
}

export type BrandRuleType = 'color' | 'font' | 'logo' | 'composition' | 'custom';
export type BrandRuleSeverity = 'error' | 'warning';

export interface BrandRule {
  id?: number;
  projectId: number;
  name: string;
  type: BrandRuleType;
  severity: BrandRuleSeverity;
  config: string;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CanvasSnapshot {
  id?: number;
  projectId: number;
  label: string;
  thumbnail: string;
  canvasData: string;
  createdAt: Date;
}

export type BatchTaskStatus = 'pending' | 'running' | 'done' | 'error';

export interface BatchTask {
  id?: number;
  projectId: number;
  sourceImageData: string;
  targetSizes: string;
  status: BatchTaskStatus;
  results: string;
  createdAt: Date;
  completedAt?: Date;
}

export interface StorageStats {
  projectCount: number;
  imageCount: number;
  messageCount: number;
  memoryCount: number;
  estimatedSizeMB: number;
}

export interface UsageStats {
  totalGenerations: number;
  totalCostUsd: number;
  todayGenerations: number;
  todayCostUsd: number;
  byProject: { projectId: number; title: string; count: number; costUsd: number }[];
}

export interface DailyUsage {
  date: string;
  generations: number;
  costUsd: number;
}

export interface BrandViolation {
  ruleId: number;
  ruleName: string;
  severity: BrandRuleSeverity;
  message: string;
  suggestion?: string;
}