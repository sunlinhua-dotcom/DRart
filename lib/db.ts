// ============================================
// DIGIREPUB SUPERART 数据库层 (SQLite via better-sqlite3)
// ============================================
import 'server-only';
// 所有 export 函数签名与原 Dexie 版本完全一致
// 消费端（page.tsx, SmartCanvas.tsx 等）无需修改

import { db } from './db-sqlite';
import {
  projects, images, messages, memories,
  usageRecords, brandRules, snapshots, batchTasks,
  brandAssets, fonts, palettes, markLayers,
} from './db-schema';
import { eq, desc, asc, and, sql } from 'drizzle-orm';
import { saveImageToFile, saveImageOptimized, deleteImageFile, toImageUrl, getImageFileSize } from './image-storage';

// ============================================
// 类型定义（从 db-types.ts re-export）
// ============================================
export type {
  Project, GeneratedImage, ChatMessage, AgentStep,
  MemoryCategory, ProjectMemory, UsageRecord,
  BrandRuleType, BrandRuleSeverity, BrandRule,
  CanvasSnapshot, BatchTaskStatus, BatchTask,
  StorageStats, UsageStats, DailyUsage,
} from './db-types';

import type {
  Project, GeneratedImage, ChatMessage,
  MemoryCategory, ProjectMemory, UsageRecord,
  StorageStats, UsageStats, DailyUsage,
} from './db-types';

// ─── 费用常量（保持不变） ─────────────────────
export const IMAGE_COST_USD: Record<string, number> = {
  '0.5K': 0.045, '1K': 0.067, '2K': 0.101, '4K': 0.151,
};

export const OPERATION_COST_MATRIX = {
  generate: { label: '文生图', icon: '✨', description: '从文字描述生成图片', costs: { '0.5K': 0.045, '1K': 0.067, '2K': 0.101, '4K': 0.151 } },
  inpaint: { label: '智能修图', icon: '🖌️', description: '局部涂抹重绘 / Inpaint', costs: { '0.5K': 0.052, '1K': 0.078, '2K': 0.118, '4K': 0.176 } },
  mark_edit: { label: '标注编辑', icon: '📍', description: '语义 Mark 点精准编辑', costs: { '0.5K': 0.060, '1K': 0.089, '2K': 0.134, '4K': 0.201 } },
  batch: { label: '批量延展', icon: '⚡', description: '多尺寸批量生成（折扣价）', costs: { '0.5K': 0.038, '1K': 0.057, '2K': 0.086, '4K': 0.128 } },
} as const;

export const USD_TO_CNY = 7.25;

// ─── 辅助：日期转换 ────────────────────────────
function toISOString(d: Date | string): string {
  return d instanceof Date ? d.toISOString() : String(d);
}
function toDate(s: string): Date {
  return new Date(s);
}

// ============================================
// 项目 CRUD — v2: 全部按 userId 隔离
// ============================================

/**
 * 创建项目。userId 必传（server actions 层会从 session 拿）。
 * 不登录调用者直接 throw，而不是静默创建全局项目。
 */
export async function createProject(title: string = '未命名项目', userId: string): Promise<number> {
  if (!userId) throw new Error('createProject: userId is required');
  const now = toISOString(new Date());
  const result = db.insert(projects).values({ userId, title, createdAt: now, updatedAt: now }).returning().get();
  return result.id;
}

export async function getRecentProjects(userId: string, limit: number = 10): Promise<Project[]> {
  if (!userId) return [];
  const rows = db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt)).limit(limit).all();
  return rows.map(r => ({ ...r, createdAt: toDate(r.createdAt), updatedAt: toDate(r.updatedAt), toneMd: r.toneMd ?? undefined, thumbnail: r.thumbnail ?? undefined, userId: r.userId ?? undefined }));
}

export async function getAllProjects(userId: string): Promise<Project[]> {
  if (!userId) return [];
  const rows = db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt)).all();
  return rows.map(r => ({ ...r, createdAt: toDate(r.createdAt), updatedAt: toDate(r.updatedAt), toneMd: r.toneMd ?? undefined, thumbnail: r.thumbnail ?? undefined, userId: r.userId ?? undefined }));
}

export async function searchProjects(userId: string, query: string): Promise<Project[]> {
  const q = query.toLowerCase().trim();
  if (!q) return getAllProjects(userId);
  const all = await getAllProjects(userId);
  return all.filter(p => p.title.toLowerCase().includes(q));
}

/**
 * 取单个项目。必须传 userId，且返回的项目 user_id 必须匹配，否则返回 undefined。
 * legacy 项目（user_id=NULL）当前不展示给任何用户。
 */
export async function getProject(id: number, userId: string): Promise<Project | undefined> {
  if (!userId) return undefined;
  const row = db.select().from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .get();
  if (!row) return undefined;
  return { ...row, createdAt: toDate(row.createdAt), updatedAt: toDate(row.updatedAt), toneMd: row.toneMd ?? undefined, thumbnail: row.thumbnail ?? undefined, userId: row.userId ?? undefined };
}

/** 内部：检查项目是否属于该用户；否返回 false。 */
function _ownsProject(id: number, userId: string): boolean {
  if (!userId) return false;
  const row = db.select({ userId: projects.userId }).from(projects).where(eq(projects.id, id)).get();
  return !!row && row.userId === userId;
}

export async function updateProjectTitle(id: number, title: string, userId: string): Promise<void> {
  if (!_ownsProject(id, userId)) return;
  db.update(projects).set({ title, updatedAt: toISOString(new Date()) }).where(eq(projects.id, id)).run();
}

export async function updateProjectThumbnail(id: number, thumbnail: string, userId: string): Promise<void> {
  if (!_ownsProject(id, userId)) return;
  let thumbFilename = thumbnail;
  if (thumbnail.startsWith('data:')) {
    // M2.4: 走 WebP@85 压缩 + 自动落 thumb/preview
    const persisted = await saveImageOptimized(thumbnail);
    thumbFilename = toImageUrl(persisted.filename);
  }
  db.update(projects).set({ thumbnail: thumbFilename, updatedAt: toISOString(new Date()) }).where(eq(projects.id, id)).run();
}

export async function updateProjectToneMd(id: number, toneMd: string, userId: string): Promise<void> {
  if (!_ownsProject(id, userId)) return;
  db.update(projects).set({ toneMd, updatedAt: toISOString(new Date()) }).where(eq(projects.id, id)).run();
}

export async function getProjectToneMd(id: number, userId: string): Promise<string> {
  if (!_ownsProject(id, userId)) return '';
  return _getProjectToneMdRaw(id);
}

/** 内部使用：不做用户校验（调用方已保证项目归属） */
function _getProjectToneMdRaw(id: number): string {
  const row = db.select({ toneMd: projects.toneMd }).from(projects).where(eq(projects.id, id)).get();
  return row?.toneMd || '';
}

export async function deleteProject(id: number, userId: string): Promise<void> {
  if (!_ownsProject(id, userId)) return;
  const imgs = db.select({ filename: images.filename }).from(images).where(eq(images.projectId, id)).all();
  for (const img of imgs) deleteImageFile(img.filename);
  db.delete(images).where(eq(images.projectId, id)).run();
  db.delete(messages).where(eq(messages.projectId, id)).run();
  db.delete(memories).where(eq(memories.projectId, id)).run();
  db.delete(usageRecords).where(eq(usageRecords.projectId, id)).run();
  db.delete(brandRules).where(eq(brandRules.projectId, id)).run();
  db.delete(snapshots).where(eq(snapshots.projectId, id)).run();
  db.delete(batchTasks).where(eq(batchTasks.projectId, id)).run();
  db.delete(projects).where(eq(projects.id, id)).run();
}

export async function deleteProjects(ids: number[], userId: string): Promise<void> {
  for (const id of ids) await deleteProject(id, userId);
}

// ============================================
// 消息
// ============================================

export async function addMessage(msg: Omit<ChatMessage, 'id'>): Promise<number> {
  const result = db.insert(messages).values({
    projectId: msg.projectId,
    role: msg.role,
    content: msg.content,
    images: msg.images ? JSON.stringify(msg.images) : null,
    agentSteps: msg.agentSteps ? JSON.stringify(msg.agentSteps) : null,
    createdAt: toISOString(msg.createdAt),
  }).returning().get();
  return result.id;
}

export async function getProjectMessages(projectId: number): Promise<ChatMessage[]> {
  const rows = db.select().from(messages).where(eq(messages.projectId, projectId)).orderBy(messages.createdAt).all();
  return rows.map(r => ({
    id: r.id,
    projectId: r.projectId,
    role: r.role as ChatMessage['role'],
    content: r.content,
    images: r.images ? JSON.parse(r.images) : undefined,
    agentSteps: r.agentSteps ? JSON.parse(r.agentSteps) : undefined,
    createdAt: toDate(r.createdAt),
  }));
}

// ============================================
// 图片（存文件系统，SQLite 只存文件名引用）
// ============================================

export async function addGeneratedImage(img: Omit<GeneratedImage, 'id'>): Promise<number> {
  // M2.4: 走 WebP@85 压缩 + 顺带产 thumb/preview
  // 老的 saveImageToFile 仍保留作为 fallback,如果 dataURI 解析失败时降级
  let filename: string;
  let fileSize: number;
  try {
    const persisted = await saveImageOptimized(img.imageData);
    filename = persisted.filename;
    fileSize = persisted.bytes;
  } catch {
    filename = saveImageToFile(img.imageData);
    fileSize = getImageFileSize(filename);
  }

  const result = db.insert(images).values({
    projectId: img.projectId,
    prompt: img.prompt,
    filename,
    width: img.width,
    height: img.height,
    aspectRatio: img.aspectRatio,
    parentId: img.parentId ?? null,
    extraData: img.extraData ?? null,
    estimatedBytes: fileSize,
    createdAt: toISOString(img.createdAt),
  }).returning().get();

  // 更新项目缩略图（内部调用，不走 user 校验）
  const url = `/api/images/${filename}`;
  db.update(projects).set({ thumbnail: url, updatedAt: toISOString(new Date()) }).where(eq(projects.id, img.projectId)).run();

  return result.id;
}

/**
 * #22: getProjectImages 支持分页
 *   - 默认返回最近 200 张（按创建时间升序）
 *   - 大项目不再一次性返回全部（避免 N 张 × 每张 URL 字符串的开销）
 *   - 消费端需要更多可传 `offset`
 */
export async function getProjectImages(
  projectId: number,
  opts: { limit?: number; offset?: number } = {},
): Promise<GeneratedImage[]> {
  const limit = Math.max(1, Math.min(1000, opts.limit ?? 200));
  const offset = Math.max(0, opts.offset ?? 0);
  const rows = db.select().from(images)
    .where(eq(images.projectId, projectId))
    .orderBy(asc(images.createdAt))
    .limit(limit)
    .offset(offset)
    .all();
  return rows.map(r => ({
    id: r.id,
    projectId: r.projectId,
    prompt: r.prompt,
    imageData: toImageUrl(r.filename),
    width: r.width,
    height: r.height,
    aspectRatio: r.aspectRatio,
    parentId: r.parentId,
    extraData: r.extraData,
    estimatedBytes: r.estimatedBytes ?? undefined,
    createdAt: toDate(r.createdAt),
  }));
}

export async function getProjectImageCount(projectId: number): Promise<number> {
  const result = db.select({ count: sql<number>`count(*)` }).from(images).where(eq(images.projectId, projectId)).get();
  return result?.count ?? 0;
}

// ============================================
// 存储统计
// ============================================



export async function getStorageStats(): Promise<StorageStats> {
  const projectCount = db.select({ count: sql<number>`count(*)` }).from(projects).get()?.count ?? 0;
  const imageCount = db.select({ count: sql<number>`count(*)` }).from(images).get()?.count ?? 0;
  const messageCount = db.select({ count: sql<number>`count(*)` }).from(messages).get()?.count ?? 0;
  const memoryCount = db.select({ count: sql<number>`count(*)` }).from(memories).get()?.count ?? 0;
  const totalBytes = db.select({ total: sql<number>`coalesce(sum(estimated_bytes), 0)` }).from(images).get()?.total ?? 0;

  return {
    projectCount,
    imageCount,
    messageCount,
    memoryCount,
    estimatedSizeMB: Math.round(totalBytes / 1024 / 1024 * 10) / 10,
  };
}

export async function clearAllData(): Promise<void> {
  // 删除所有图片文件
  const allImages = db.select({ filename: images.filename }).from(images).all();
  for (const img of allImages) deleteImageFile(img.filename);

  db.delete(projects).run();
  db.delete(images).run();
  db.delete(messages).run();
  db.delete(memories).run();
  db.delete(usageRecords).run();
  db.delete(brandRules).run();
  db.delete(snapshots).run();
  db.delete(batchTasks).run();
}

// ============================================
// AI 记忆系统
// ============================================

export async function addMemory(
  projectId: number, category: MemoryCategory, key: string, content: string, importance: number = 5
): Promise<number> {
  const now = toISOString(new Date());
  const result = db.insert(memories).values({ projectId, category, key, content, importance, createdAt: now, updatedAt: now }).returning().get();
  return result.id;
}

export async function upsertMemory(
  projectId: number, category: MemoryCategory, key: string, content: string, importance: number = 5
): Promise<void> {
  const existing = db.select().from(memories)
    .where(and(eq(memories.projectId, projectId), eq(memories.category, category), eq(memories.key, key)))
    .get();

  if (existing) {
    db.update(memories).set({ content, importance, updatedAt: toISOString(new Date()) }).where(eq(memories.id, existing.id)).run();
  } else {
    await addMemory(projectId, category, key, content, importance);
  }
}

export async function getProjectMemories(projectId: number): Promise<ProjectMemory[]> {
  const rows = db.select().from(memories).where(eq(memories.projectId, projectId)).orderBy(desc(memories.updatedAt)).all();
  return rows.map(r => ({
    ...r,
    category: r.category as MemoryCategory,
    createdAt: toDate(r.createdAt),
    updatedAt: toDate(r.updatedAt),
  }));
}

export async function getProjectMemoriesByCategory(projectId: number, category: MemoryCategory): Promise<ProjectMemory[]> {
  const rows = db.select().from(memories).where(and(eq(memories.projectId, projectId), eq(memories.category, category))).orderBy(desc(memories.updatedAt)).all();
  return rows.map(r => ({
    ...r,
    category: r.category as MemoryCategory,
    createdAt: toDate(r.createdAt),
    updatedAt: toDate(r.updatedAt),
  }));
}

export async function deleteMemory(id: number): Promise<void> {
  db.delete(memories).where(eq(memories.id, id)).run();
}

export async function getProjectMemoryCount(projectId: number): Promise<number> {
  const result = db.select({ count: sql<number>`count(*)` }).from(memories).where(eq(memories.projectId, projectId)).get();
  return result?.count ?? 0;
}

export async function clearProjectMemories(projectId: number): Promise<void> {
  db.delete(memories).where(eq(memories.projectId, projectId)).run();
}

export async function buildProjectContext(projectId: number, maxTokenEstimate: number = 2000): Promise<string> {
  const sections: string[] = [];

  const toneMd = _getProjectToneMdRaw(projectId);
  if (toneMd.trim()) {
    sections.push('## 项目调性\n\n' + toneMd.trim());
  }

  const mems = await getProjectMemories(projectId);
  if (mems.length === 0 && !toneMd.trim()) return '';

  if (mems.length > 0) {
    mems.sort((a, b) => b.importance - a.importance);

    const categoryLabels: Record<MemoryCategory, string> = {
      instruction: '项目指令', preference: '用户偏好', style: '风格记忆',
      context: '上下文摘要', edit_history: '编辑历史',
    };

    const groups: Record<string, ProjectMemory[]> = {};
    for (const m of mems) {
      if (!groups[m.category]) groups[m.category] = [];
      groups[m.category].push(m);
    }

    const categoryOrder: MemoryCategory[] = ['instruction', 'preference', 'style', 'context', 'edit_history'];
    const lines: string[] = ['## 项目记忆', ''];
    let charCount = sections.join('\n').length;

    for (const cat of categoryOrder) {
      const items = groups[cat];
      if (!items || items.length === 0) continue;
      lines.push(`### ${categoryLabels[cat]}`);
      for (const m of items) {
        const line = `- **${m.key}**: ${m.content}`;
        if (charCount + line.length > maxTokenEstimate) break;
        lines.push(line);
        charCount += line.length;
      }
      lines.push('');
      if (charCount > maxTokenEstimate) break;
    }
    sections.push(lines.join('\n'));
  }

  return sections.join('\n\n---\n\n');
}

export async function autoExtractMemories(
  projectId: number, userPrompt: string, aiResponse: string,
  editActions?: { element: string; action: string }[]
): Promise<void> {
  if (editActions && editActions.length > 0) {
    const summary = editActions.map(a => `${a.element}: ${a.action}`).join('; ');
    const now = new Date();
    await upsertMemory(projectId, 'edit_history', `编辑操作 [${now.toLocaleDateString('zh-CN')}]`, summary, 3);
  }

  const styleKeywords = [
    '极简', '复古', '未来感', '浮世绘', '水彩', '油画', '赛博朋克',
    '商务', '休闲', '潮流', '暖色', '冷色', '暗色', '浅色',
    '扁平化', '拟物化', '立体', '渐变', '透明',
    'minimalist', 'vintage', 'cyberpunk', 'watercolor',
  ];
  const combined = `${userPrompt} ${aiResponse}`.toLowerCase();
  const matched = styleKeywords.filter(kw => combined.includes(kw));
  if (matched.length > 0) {
    await upsertMemory(projectId, 'style', '检测到的风格元素', `本项目涉及的视觉风格: ${matched.join(', ')}`, 6);
  }
}

// ============================================
// 用量 & 费用统计
// ============================================

function guessImageSizeCategory(aspectRatio: string): string {
  const sizeMap: Record<string, string> = {
    '1:1': '1K', '4:3': '1K', '3:4': '1K', '16:9': '1K', '9:16': '1K',
    '3:2': '1K', '2:3': '1K', '21:9': '2K', '9:21': '2K',
  };
  return sizeMap[aspectRatio] || '1K';
}

// M2.6: recordUsage 升级,新参 details 装 token 细目(全部可选,旧调用不受影响)
export interface UsageDetails {
  userId?: string | null;
  batchMode?: 'independent' | 'grid' | null;
  batchCount?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  thinkingTokens?: number | null;
  imageBytesIn?: number | null;
  imageBytesOut?: number | null;
  creditsCharged?: number | null;
  durationMs?: number | null;
  succeeded?: boolean | null;
  errorCode?: string | null;
}

export async function recordUsage(
  projectId: number,
  action: UsageRecord['action'],
  aspectRatio: string,
  model: string = 'gemini-3.1-flash-image',
  details?: UsageDetails,
): Promise<void> {
  const sizeCategory = guessImageSizeCategory(aspectRatio);
  const costUsd = IMAGE_COST_USD[sizeCategory] || IMAGE_COST_USD['1K'];
  db.insert(usageRecords).values({
    projectId, action, model, imageSize: sizeCategory, aspectRatio, costUsd,
    userId: details?.userId ?? null,
    batchMode: details?.batchMode ?? null,
    batchCount: details?.batchCount ?? null,
    inputTokens: details?.inputTokens ?? null,
    outputTokens: details?.outputTokens ?? null,
    thinkingTokens: details?.thinkingTokens ?? null,
    imageBytesIn: details?.imageBytesIn ?? null,
    imageBytesOut: details?.imageBytesOut ?? null,
    creditsCharged: details?.creditsCharged ?? null,
    durationMs: details?.durationMs ?? null,
    succeeded: details?.succeeded ?? null,
    errorCode: details?.errorCode ?? null,
    createdAt: toISOString(new Date()),
  }).run();
}



export async function getUsageStats(userId?: string): Promise<UsageStats> {
  const allRecords = db.select().from(usageRecords).all();
  // 如果提供了 userId 就过滤该用户的项目；否则列出所有（admin/全局统计）
  const projectRows = userId
    ? db.select().from(projects).where(eq(projects.userId, userId)).all()
    : db.select().from(projects).all();
  const allProjects = projectRows.map(r => ({ ...r, createdAt: toDate(r.createdAt), updatedAt: toDate(r.updatedAt), toneMd: r.toneMd ?? undefined, thumbnail: r.thumbnail ?? undefined, userId: r.userId ?? undefined }));
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let totalCostUsd = 0;
  let todayGenerations = 0;
  let todayCostUsd = 0;
  const projectMap: Record<number, { count: number; costUsd: number }> = {};

  for (const r of allRecords) {
    totalCostUsd += r.costUsd;
    const createdAt = toDate(r.createdAt);
    if (createdAt >= todayStart) {
      todayGenerations++;
      todayCostUsd += r.costUsd;
    }
    if (!projectMap[r.projectId]) projectMap[r.projectId] = { count: 0, costUsd: 0 };
    projectMap[r.projectId].count++;
    projectMap[r.projectId].costUsd += r.costUsd;
  }

  const byProject = Object.entries(projectMap).map(([pid, data]) => {
    const project = allProjects.find(p => p.id === Number(pid));
    return { projectId: Number(pid), title: project?.title || '已删除项目', count: data.count, costUsd: data.costUsd };
  }).sort((a, b) => b.costUsd - a.costUsd);

  return { totalGenerations: allRecords.length, totalCostUsd, todayGenerations, todayCostUsd, byProject };
}



export async function getWeeklyUsage(): Promise<DailyUsage[]> {
  const allRecords = db.select().from(usageRecords).all();
  const now = new Date();
  const result: DailyUsage[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const label = `${d.getMonth() + 1}/${d.getDate()}`;
    const dayRecords = allRecords.filter(r => {
      const created = toDate(r.createdAt);
      return created >= dayStart && created < dayEnd;
    });
    result.push({ date: label, generations: dayRecords.length, costUsd: dayRecords.reduce((sum, r) => sum + r.costUsd, 0) });
  }
  return result;
}

// ============================================
// 版本快照 CRUD
// ============================================

export interface CanvasSnapshotRow {
  id: number;
  projectId: number;
  label: string;
  thumbnail: string;
  canvasData: string;
  createdAt: string;
}

/**
 * createSnapshot (M2.7) — LZ 压缩 + 每 10 次全量,中间存 delta
 * canvasData 入参可以是:
 *   - JSON 字符串(老接口) — 自动 LZ 压缩成 v2:lz:
 *   - 已经是 v2:lz: / v2:dlt: 的编码(测试或显式调用)
 */
export async function createSnapshot(
  projectId: number,
  label: string,
  canvasData: string,
  thumbnail: string,
): Promise<CanvasSnapshotRow> {
  const { encodeFullSnapshot, encodeDeltaSnapshot, decodeSnapshot, SNAPSHOT_FULL_INTERVAL } =
    await import('./snapshot-codec');

  const now = new Date().toISOString();

  // 决定该次存全量还是 delta
  let stored = canvasData;
  if (!canvasData.startsWith('v2:')) {
    // 该项目最新一条全量在第几位?
    const recent = db.select({ id: snapshots.id, canvasData: snapshots.canvasData })
      .from(snapshots).where(eq(snapshots.projectId, projectId))
      .all() as Array<{ id: number; canvasData: string }>;
    const fullSnapshots = recent.filter(r => r.canvasData.startsWith('v2:lz:') || !r.canvasData.startsWith('v2:'));
    const sinceLastFull = recent.length - (fullSnapshots[fullSnapshots.length - 1] ? fullSnapshots.length - 1 : 0);

    if (recent.length > 0 && sinceLastFull < SNAPSHOT_FULL_INTERVAL) {
      // 有 base 且没到全量周期 → 存 delta
      const lastFull = fullSnapshots[fullSnapshots.length - 1];
      try {
        const baseState = decodeSnapshot(lastFull.canvasData);
        let currentState: unknown;
        try { currentState = JSON.parse(canvasData); }
        catch { currentState = canvasData; } // 不是 JSON,fallback 全量
        if (currentState !== canvasData) {
          stored = encodeDeltaSnapshot(lastFull.id, baseState, currentState);
        } else {
          stored = encodeFullSnapshot(canvasData);
        }
      } catch {
        stored = encodeFullSnapshot(canvasData);
      }
    } else {
      stored = encodeFullSnapshot(canvasData);
    }
  }

  const result = db.insert(snapshots).values({
    projectId,
    label,
    thumbnail,
    canvasData: stored,
    createdAt: now,
  }).returning().get();
  return result as CanvasSnapshotRow;
}

export async function getProjectSnapshots(projectId: number): Promise<CanvasSnapshotRow[]> {
  const rows = db.select().from(snapshots).where(eq(snapshots.projectId, projectId)).all();
  return (rows as CanvasSnapshotRow[]).sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return tb - ta;  // newest first
  });
}

/** 解码一条 snapshot 的 canvasData → 原始 JSON 字符串(给前端用) */
export async function readSnapshot(id: number): Promise<string | null> {
  const row = db.select().from(snapshots).where(eq(snapshots.id, id)).get() as
    | { canvasData: string; projectId: number } | undefined;
  if (!row) return null;
  const { decodeSnapshot } = await import('./snapshot-codec');
  const resolveBase = (baseId: number): string | null => {
    const base = db.select({ canvasData: snapshots.canvasData })
      .from(snapshots).where(eq(snapshots.id, baseId)).get();
    return base?.canvasData ?? null;
  };
  try {
    const state = decodeSnapshot(row.canvasData, resolveBase);
    return typeof state === 'string' ? state : JSON.stringify(state);
  } catch (err) {
    console.error('[snapshot] decode failed', err);
    return null;
  }
}

export async function deleteSnapshot(id: number): Promise<void> {
  db.delete(snapshots).where(eq(snapshots.id, id)).run();
}

// ============================================
// M3.5 · Mark 命名图层(Pin 集合保存为 layer)
// ============================================

export interface MarkLayerRow {
  id: number;
  projectId: number;
  imageId: number;
  name: string;
  pinsJson: string;
  createdAt: string;
}

export async function createMarkLayer(
  projectId: number,
  imageId: number,
  name: string,
  pins: unknown,
): Promise<MarkLayerRow> {
  const now = new Date().toISOString();
  const result = db.insert(markLayers).values({
    projectId,
    imageId,
    name,
    pinsJson: JSON.stringify(pins),
    createdAt: now,
  }).returning().get();
  return result as MarkLayerRow;
}

export async function listMarkLayers(projectId: number, imageId?: number): Promise<MarkLayerRow[]> {
  const cond = imageId !== undefined
    ? and(eq(markLayers.projectId, projectId), eq(markLayers.imageId, imageId))
    : eq(markLayers.projectId, projectId);
  const rows = db.select().from(markLayers).where(cond).orderBy(desc(markLayers.createdAt)).all();
  return rows as MarkLayerRow[];
}

export async function readMarkLayer(id: number): Promise<MarkLayerRow | null> {
  const row = db.select().from(markLayers).where(eq(markLayers.id, id)).get();
  return (row as MarkLayerRow) ?? null;
}

export async function deleteMarkLayer(id: number): Promise<void> {
  db.delete(markLayers).where(eq(markLayers.id, id)).run();
}

// ============================================
// M3.5 · Brand Assets / Fonts / Palettes (user 级)
// ============================================

export interface BrandAssetRow {
  id: number;
  userId: string;
  type: string;
  name: string;
  format: string;
  filename: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  svgData: string | null;
  originalFilename: string | null;
  tags: string | null;
  createdAt: string;
}

export async function createBrandAsset(
  userId: string,
  input: Omit<BrandAssetRow, 'id' | 'userId' | 'createdAt'>,
): Promise<BrandAssetRow> {
  const result = db.insert(brandAssets).values({
    userId,
    type: input.type,
    name: input.name,
    format: input.format,
    filename: input.filename,
    width: input.width ?? null,
    height: input.height ?? null,
    bytes: input.bytes ?? null,
    svgData: input.svgData ?? null,
    originalFilename: input.originalFilename ?? null,
    tags: input.tags ?? null,
    createdAt: new Date().toISOString(),
  }).returning().get();
  return result as BrandAssetRow;
}

export async function listBrandAssets(userId: string, type?: string): Promise<BrandAssetRow[]> {
  const cond = type
    ? and(eq(brandAssets.userId, userId), eq(brandAssets.type, type))
    : eq(brandAssets.userId, userId);
  const rows = db.select().from(brandAssets).where(cond).orderBy(desc(brandAssets.createdAt)).all();
  return rows as BrandAssetRow[];
}

export async function deleteBrandAsset(id: number, userId: string): Promise<void> {
  // 校验所有权
  const row = db.select({ userId: brandAssets.userId, filename: brandAssets.filename, originalFilename: brandAssets.originalFilename })
    .from(brandAssets).where(eq(brandAssets.id, id)).get();
  if (!row || row.userId !== userId) return;
  if (row.filename) deleteImageFile(row.filename);
  db.delete(brandAssets).where(eq(brandAssets.id, id)).run();
}

export interface FontRow {
  id: number;
  userId: string;
  family: string;
  format: string;
  filename: string;
  bytes: number | null;
  weight: number;
  style: string;
  preview: string | null;
  createdAt: string;
}

export async function createFont(
  userId: string,
  input: Omit<FontRow, 'id' | 'userId' | 'createdAt'>,
): Promise<FontRow> {
  const result = db.insert(fonts).values({
    userId,
    family: input.family,
    format: input.format,
    filename: input.filename,
    bytes: input.bytes ?? null,
    weight: input.weight ?? 400,
    style: input.style ?? 'normal',
    preview: input.preview ?? null,
    createdAt: new Date().toISOString(),
  }).returning().get();
  return result as FontRow;
}

export async function listFonts(userId: string): Promise<FontRow[]> {
  const rows = db.select().from(fonts).where(eq(fonts.userId, userId)).orderBy(asc(fonts.family)).all();
  return rows as FontRow[];
}

export async function deleteFont(id: number, userId: string): Promise<void> {
  const row = db.select({ userId: fonts.userId }).from(fonts).where(eq(fonts.id, id)).get();
  if (!row || row.userId !== userId) return;
  db.delete(fonts).where(eq(fonts.id, id)).run();
}

export interface PaletteRow {
  id: number;
  userId: string;
  name: string;
  colors: string;       // JSON: ['#xxxxxx', ...]
  source: string | null;
  createdAt: string;
}

export async function createPalette(
  userId: string,
  name: string,
  colors: string[],
  source?: string,
): Promise<PaletteRow> {
  const result = db.insert(palettes).values({
    userId,
    name,
    colors: JSON.stringify(colors),
    source: source ?? null,
    createdAt: new Date().toISOString(),
  }).returning().get();
  return result as PaletteRow;
}

export async function listPalettes(userId: string): Promise<PaletteRow[]> {
  const rows = db.select().from(palettes).where(eq(palettes.userId, userId)).orderBy(desc(palettes.createdAt)).all();
  return rows as PaletteRow[];
}

export async function deletePalette(id: number, userId: string): Promise<void> {
  const row = db.select({ userId: palettes.userId }).from(palettes).where(eq(palettes.id, id)).get();
  if (!row || row.userId !== userId) return;
  db.delete(palettes).where(eq(palettes.id, id)).run();
}
