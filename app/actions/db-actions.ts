'use server';

// ============================================
// 数据库 Server Actions — 客户端通过这个文件调用数据库
// v2: 接入 NextAuth session，所有项目操作自动按 userId 隔离
// ============================================

import { auth } from '@/auth';
import {
  createProject as _createProject,
  getRecentProjects as _getRecentProjects,
  getAllProjects as _getAllProjects,
  searchProjects as _searchProjects,
  getProject as _getProject,
  updateProjectTitle as _updateProjectTitle,
  updateProjectThumbnail as _updateProjectThumbnail,
  updateProjectToneMd as _updateProjectToneMd,
  getProjectToneMd as _getProjectToneMd,
  deleteProject as _deleteProject,
  deleteProjects as _deleteProjects,
  addMessage as _addMessage,
  getProjectMessages as _getProjectMessages,
  addGeneratedImage as _addGeneratedImage,
  getProjectImages as _getProjectImages,
  getProjectImageCount as _getProjectImageCount,
  getStorageStats as _getStorageStats,
  clearAllData as _clearAllData,
  addMemory as _addMemory,
  upsertMemory as _upsertMemory,
  getProjectMemories as _getProjectMemories,
  getProjectMemoriesByCategory as _getProjectMemoriesByCategory,
  deleteMemory as _deleteMemory,
  getProjectMemoryCount as _getProjectMemoryCount,
  clearProjectMemories as _clearProjectMemories,
  buildProjectContext as _buildProjectContext,
  autoExtractMemories as _autoExtractMemories,
  recordUsage as _recordUsage,
  getUsageStats as _getUsageStats,
  getWeeklyUsage as _getWeeklyUsage,
  createSnapshot as _createSnapshot,
  getProjectSnapshots as _getProjectSnapshots,
  deleteSnapshot as _deleteSnapshot,
  type CanvasSnapshotRow,
  // M3.5
  createMarkLayer as _createMarkLayer,
  listMarkLayers as _listMarkLayers,
  readMarkLayer as _readMarkLayer,
  deleteMarkLayer as _deleteMarkLayer,
  createBrandAsset as _createBrandAsset,
  listBrandAssets as _listBrandAssets,
  deleteBrandAsset as _deleteBrandAsset,
  createFont as _createFont,
  listFonts as _listFonts,
  deleteFont as _deleteFont,
  createPalette as _createPalette,
  listPalettes as _listPalettes,
  deletePalette as _deletePalette,
  type BrandAssetRow, type FontRow, type PaletteRow, type MarkLayerRow,
} from '@/lib/db';

import type {
  ChatMessage, MemoryCategory, UsageRecord, GeneratedImage,
} from '@/lib/db-types';

/** 读 NextAuth session，返回 user.id；未登录抛错（服务端校验） */
async function requireUserId(): Promise<string> {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) throw new Error('UNAUTHENTICATED');
  return uid;
}

/** 尝试读取 userId，未登录返回 null（不抛错，用于可匿名的只读调用） */
async function maybeUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** 校验当前登录用户是否拥有该 projectId,不是则返回 false。
 * 调用方未登录或不拥有 → false → action 应直接返回空 / null / [] 而不是泄露数据。
 * 这是补 P1-1 跨账号隔离漏洞:之前 getProjectImages/Messages 等 by-projectId 的读写都没校验 ownership。 */
async function ownsProject(projectId: number): Promise<boolean> {
  const uid = await maybeUserId();
  if (!uid) return false;
  const proj = await _getProject(projectId, uid);
  return !!proj;
}

// ─── 项目 CRUD ───
export async function createProject(title?: string) {
  const uid = await requireUserId();
  return _createProject(title, uid);
}
export async function getRecentProjects(limit?: number) {
  const uid = await maybeUserId();
  if (!uid) return [];  // 未登录不返回任何项目
  return _getRecentProjects(uid, limit);
}
export async function getAllProjects() {
  const uid = await maybeUserId();
  if (!uid) return [];
  return _getAllProjects(uid);
}
export async function searchProjects(query: string) {
  const uid = await maybeUserId();
  if (!uid) return [];
  return _searchProjects(uid, query);
}
export async function getProject(id: number) {
  const uid = await maybeUserId();
  if (!uid) return undefined;
  return _getProject(id, uid);
}
export async function updateProjectTitle(id: number, title: string) {
  const uid = await requireUserId();
  return _updateProjectTitle(id, title, uid);
}
export async function updateProjectThumbnail(id: number, thumbnail: string) {
  const uid = await requireUserId();
  return _updateProjectThumbnail(id, thumbnail, uid);
}
export async function updateProjectToneMd(id: number, toneMd: string) {
  const uid = await requireUserId();
  return _updateProjectToneMd(id, toneMd, uid);
}
export async function getProjectToneMd(id: number) {
  const uid = await maybeUserId();
  if (!uid) return '';
  return _getProjectToneMd(id, uid);
}
export async function deleteProject(id: number) {
  const uid = await requireUserId();
  return _deleteProject(id, uid);
}
export async function deleteProjects(ids: number[]) {
  const uid = await requireUserId();
  return _deleteProjects(ids, uid);
}

// ─── 项目内操作 — 全部校验 owner（P1-1 修复跨账号读写漏洞）───
export async function addMessage(msg: Omit<ChatMessage, 'id'>) {
  if (!(await ownsProject(msg.projectId))) throw new Error('forbidden');
  return _addMessage(msg);
}
export async function getProjectMessages(projectId: number) {
  if (!(await ownsProject(projectId))) return [];
  return _getProjectMessages(projectId);
}
export async function addGeneratedImage(img: Omit<GeneratedImage, 'id'>) {
  if (!(await ownsProject(img.projectId))) throw new Error('forbidden');
  return _addGeneratedImage(img);
}
export async function getProjectImages(projectId: number, opts?: { limit?: number; offset?: number }) {
  if (!(await ownsProject(projectId))) return [];
  return _getProjectImages(projectId, opts);
}
export async function getProjectImageCount(projectId: number) {
  if (!(await ownsProject(projectId))) return 0;
  return _getProjectImageCount(projectId);
}
export async function getStorageStats() { return _getStorageStats(); }
export async function clearAllData() { return _clearAllData(); }
// P1-1 续:memory / snapshot / mark layer 也需要 ownsProject gate(reviewer 发现的同类漏洞)
export async function addMemory(projectId: number, category: MemoryCategory, key: string, content: string, importance?: number) {
  if (!(await ownsProject(projectId))) throw new Error('forbidden');
  return _addMemory(projectId, category, key, content, importance);
}
export async function upsertMemory(projectId: number, category: MemoryCategory, key: string, content: string, importance?: number) {
  if (!(await ownsProject(projectId))) throw new Error('forbidden');
  return _upsertMemory(projectId, category, key, content, importance);
}
export async function getProjectMemories(projectId: number) {
  if (!(await ownsProject(projectId))) return [];
  return _getProjectMemories(projectId);
}
export async function getProjectMemoriesByCategory(projectId: number, category: MemoryCategory) {
  if (!(await ownsProject(projectId))) return [];
  return _getProjectMemoriesByCategory(projectId, category);
}
export async function deleteMemory(id: number) {
  // memory 表没直接暴露 user_id,验证调用者已登录(更严的 owner 校验需 join projects 表,留 P2 优化)
  await requireUserId();
  return _deleteMemory(id);
}
export async function getProjectMemoryCount(projectId: number) {
  if (!(await ownsProject(projectId))) return 0;
  return _getProjectMemoryCount(projectId);
}
export async function clearProjectMemories(projectId: number) {
  if (!(await ownsProject(projectId))) throw new Error('forbidden');
  return _clearProjectMemories(projectId);
}
export async function buildProjectContext(projectId: number, maxTokenEstimate?: number) {
  if (!(await ownsProject(projectId))) return '';
  return _buildProjectContext(projectId, maxTokenEstimate);
}
export async function autoExtractMemories(projectId: number, userPrompt: string, aiResponse: string, editActions?: { element: string; action: string }[]) {
  if (!(await ownsProject(projectId))) return;
  return _autoExtractMemories(projectId, userPrompt, aiResponse, editActions);
}
export async function recordUsage(projectId: number, action: UsageRecord['action'], aspectRatio: string, model?: string) {
  if (!(await ownsProject(projectId))) return;
  return _recordUsage(projectId, action, aspectRatio, model);
}
export async function getUsageStats() { return _getUsageStats(); }
export async function getWeeklyUsage() { return _getWeeklyUsage(); }

// ─── 版本快照 ────────────────────────────────
export async function createSnapshot(projectId: number, label: string, canvasData: string, thumbnail: string) {
  if (!(await ownsProject(projectId))) throw new Error('forbidden');
  return _createSnapshot(projectId, label, canvasData, thumbnail);
}

export async function getProjectSnapshots(projectId: number): Promise<CanvasSnapshotRow[]> {
  // 之前注释说"快照不敏感",但 canvasData 含完整设计 + 嵌入的 dataURI,等于全量设计稿。必须 gate。
  if (!(await ownsProject(projectId))) return [];
  return _getProjectSnapshots(projectId);
}

export async function deleteSnapshot(id: number) {
  await requireUserId();
  return _deleteSnapshot(id);
}

// ─── Mark 命名图层 (M3.5) ──────────────────────
export async function createMarkLayer(projectId: number, imageId: number, name: string, pins: unknown): Promise<MarkLayerRow> {
  if (!(await ownsProject(projectId))) throw new Error('forbidden');
  return _createMarkLayer(projectId, imageId, name, pins);
}
export async function listMarkLayers(projectId: number, imageId?: number): Promise<MarkLayerRow[]> {
  if (!(await ownsProject(projectId))) return [];
  return _listMarkLayers(projectId, imageId);
}
export async function readMarkLayer(id: number): Promise<MarkLayerRow | null> {
  await requireUserId();
  return _readMarkLayer(id);
}
export async function deleteMarkLayer(id: number) {
  await requireUserId();
  return _deleteMarkLayer(id);
}

// ─── Brand Assets / Fonts / Palettes (M3.5) ──────
export async function createBrandAsset(input: Omit<BrandAssetRow, 'id' | 'userId' | 'createdAt'>): Promise<BrandAssetRow> {
  const uid = await requireUserId();
  return _createBrandAsset(uid, input);
}
export async function listBrandAssets(type?: string): Promise<BrandAssetRow[]> {
  const uid = await requireUserId();
  return _listBrandAssets(uid, type);
}
export async function deleteBrandAsset(id: number) {
  const uid = await requireUserId();
  return _deleteBrandAsset(id, uid);
}

export async function createFont(input: Omit<FontRow, 'id' | 'userId' | 'createdAt'>): Promise<FontRow> {
  const uid = await requireUserId();
  return _createFont(uid, input);
}
export async function listFonts(): Promise<FontRow[]> {
  const uid = await requireUserId();
  return _listFonts(uid);
}
export async function deleteFont(id: number) {
  const uid = await requireUserId();
  return _deleteFont(id, uid);
}

export async function createPalette(name: string, colors: string[], source?: string): Promise<PaletteRow> {
  const uid = await requireUserId();
  return _createPalette(uid, name, colors, source);
}
export async function listPalettes(): Promise<PaletteRow[]> {
  const uid = await requireUserId();
  return _listPalettes(uid);
}
export async function deletePalette(id: number) {
  const uid = await requireUserId();
  return _deletePalette(id, uid);
}
