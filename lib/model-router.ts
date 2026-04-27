// ============================================
// DIGIREPUB SUPERART — 多模型路由器
// 支持双 API 协议：Gemini (Google) + OpenAI (apiyi 中转兼容)
// ============================================

/**
 * 模型角色定义
 *
 * IMAGE — 出图专用（生成 / 编辑 / Inpaint）
 *   - 默认: gemini-3.1-flash-image-preview (Nano Banana 2) — Gemini 协议
 *   - 备选: gpt-image-2-all                                 — OpenAI 协议
 *
 * LITE — 理解专用（识别 / 分析 / 校验 / 摘要）
 *   - gemini-3.1-flash-lite-preview — Gemini 协议
 */

export type ModelRole = 'IMAGE' | 'LITE';
export type ModelProvider = 'gemini' | 'openai';

/** 可选 IMAGE 模型 KEY（store 用这个值） */
export type ImageModelKey = 'gemini-image' | 'gpt-image-2';

interface ModelConfig {
  modelId: string;
  displayName: string;
  description: string;
  provider: ModelProvider;
  supportsImageOutput: boolean;
  maxInputTokens: number;
  maxOutputTokens: number;
}

// ─── IMAGE 模型清单 ───
export const IMAGE_MODELS: Record<ImageModelKey, ModelConfig> = {
  'gemini-image': {
    modelId: process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image-preview',
    displayName: 'Nano Banana 2',
    description: 'Gemini 3.1 Flash Image · 支持参考图 + 多视图编辑',
    provider: 'gemini',
    supportsImageOutput: true,
    maxInputTokens: 131_072,
    maxOutputTokens: 32_768,
  },
  'gpt-image-2': {
    modelId: 'gpt-image-2-all',
    displayName: 'GPT Image 2',
    description: 'OpenAI · 高质量文生图（不支持参考图编辑）',
    provider: 'openai',
    supportsImageOutput: true,
    maxInputTokens: 4_096,
    maxOutputTokens: 0,
  },
};

// ─── LITE 模型清单 ───
const LITE_CONFIG: ModelConfig = {
  modelId: process.env.GEMINI_LITE_MODEL || 'gemini-3.1-flash-lite-preview',
  displayName: 'Flash Lite 3.1',
  description: '高速理解与分析（同系列，成本极低）',
  provider: 'gemini',
  supportsImageOutput: false,
  maxInputTokens: 1_000_000,
  maxOutputTokens: 8_192,
};

// ─── 公共 API ───

/** API gateway base URL（默认 apiyi.com 中转） */
export function getApiBaseRoot(): string {
  // 用户配置的可能是 https://api.apiyi.com/v1beta（gemini 风格） — 把 /v1beta 砍掉得到 root
  const raw = process.env.API_BASE_URL || 'https://generativelanguage.googleapis.com';
  return raw.replace(/\/v1beta\/?$/, '').replace(/\/v1\/?$/, '').replace(/\/$/, '');
}

/** Gemini 风格 base（含 /v1beta） */
export function getGeminiBaseUrl(): string {
  // 保留旧函数语义：返回带 /v1beta 的地址
  const raw = process.env.API_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
  return raw.endsWith('/v1beta') || raw.endsWith('/v1beta/')
    ? raw.replace(/\/$/, '')
    : `${getApiBaseRoot()}/v1beta`;
}

/** OpenAI 风格 base（含 /v1） */
export function getOpenAiBaseUrl(): string {
  return `${getApiBaseRoot()}/v1`;
}

/** API Key（两种协议都用同一把） */
export function getApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
}

export function isApiKeyConfigured(): boolean {
  return Boolean(getApiKey());
}

// ─── IMAGE 模型 ───

export function getImageModelConfig(key: ImageModelKey = 'gemini-image'): ModelConfig {
  return IMAGE_MODELS[key];
}

/** Gemini 风格 generateContent 端点（仅当 provider=gemini 时用） */
export function getGeminiGenerateEndpoint(modelId: string): string {
  return `${getGeminiBaseUrl()}/models/${modelId}:generateContent?key=${getApiKey()}`;
}

/** OpenAI 风格 images/generations 端点（仅当 provider=openai 时用） */
export function getOpenAiImagesEndpoint(): string {
  return `${getOpenAiBaseUrl()}/images/generations`;
}

/** OpenAI 风格 images/edits 端点（gpt-image 系列支持图生图） */
export function getOpenAiImageEditEndpoint(): string {
  return `${getOpenAiBaseUrl()}/images/edits`;
}

// ─── 兼容旧 API（保留所有 *.ts 已用的旧接口） ───

/** 旧接口：默认走 gemini-image。其它 server action 仍用这个。 */
export function getImageModelEndpoint(): string {
  return getGeminiGenerateEndpoint(IMAGE_MODELS['gemini-image'].modelId);
}

export function getLiteModelEndpoint(): string {
  return getGeminiGenerateEndpoint(LITE_CONFIG.modelId);
}

export function getImageModelId(): string {
  return IMAGE_MODELS['gemini-image'].modelId;
}

export function getLiteModelId(): string {
  return LITE_CONFIG.modelId;
}

// ─── 设置页用的状态汇总 ───

export function getModelStatusInfo(): Array<{
  role: ModelRole;
  modelId: string;
  displayName: string;
  description: string;
  provider: ModelProvider;
  supportsImageOutput: boolean;
}> {
  return [
    {
      role: 'IMAGE',
      ...IMAGE_MODELS['gemini-image'],
    },
    {
      role: 'IMAGE',
      ...IMAGE_MODELS['gpt-image-2'],
    },
    {
      role: 'LITE',
      ...LITE_CONFIG,
    },
  ];
}
