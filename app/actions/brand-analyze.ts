'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — 品牌 DNA 分析 + 校验
// 模型:gemini-3.1-flash-lite-preview(便宜,纯文本)
// ============================================

import { getLiteModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';

export interface AnalyzeBrandResponse {
  success: boolean;
  brandDNA?: string;
  error?: string;
}

const PROMPT = (brandName: string) => `你是品牌设计顾问。请基于公众资料给出「${brandName}」的品牌 DNA 文档,用中文 Markdown 格式输出。

请严格按以下结构,不要添加多余文字:

# ${brandName} 品牌 DNA

## 一句话定位
(15 字以内)

## 视觉风格
- 主色调:具体 hex 色值(2-3 个)
- 辅助色:hex 色值(1-2 个)
- 字体性格:衬线 / 无衬线 / 圆体 / 等等
- 图像风格:摄影 / 插画 / 3D / 极简等

## Tone of Voice
- 性格:正式 / 亲切 / 极简 / 玩味
- 常用语气词:举 3-5 个
- 禁忌:列 2-3 个不该出现的表达

## 视觉禁忌
- 列出 3 条不该使用的视觉元素

## 设计参考
- 列 3 个相似品牌作为视觉参考

如果对该品牌不熟悉,请用合理的视觉常识 + 行业惯例补全,不要拒答。`;

export async function analyzeBrandAction(brandName: string): Promise<AnalyzeBrandResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }
  if (!brandName || brandName.trim().length === 0) {
    return { success: false, error: '请提供品牌名' };
  }

  const requestBody = {
    contents: [{ parts: [{ text: PROMPT(brandName.trim()) }] }],
    generationConfig: {
      temperature: 0.6,
      topP: 0.95,
      topK: 40,
      maxOutputTokens: 2048,
    },
  };

  try {
    const endpoint = getLiteModelEndpoint();
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      kind: 'lite',
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('[brand-analyze] API Error:', response.status, errText.substring(0, 300));
      return { success: false, error: `品牌分析失败 (${response.status})` };
    }

    const data = await response.json();
    const text =
      data.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        ?.find((p: { text?: string }) => p.text)?.text || '';

    if (!text.trim()) {
      return { success: false, error: '模型返回了空内容' };
    }

    return { success: true, brandDNA: text };
  } catch (err) {
    console.error('[brand-analyze] error:', err);
    return { success: false, error: `品牌分析出错: ${describeFetchError(err, 'lite')}` };
  }
}

// ─── 品牌校验 ──────────────────────────────────
export interface ValidateBrandResponse {
  success: boolean;
  passed?: boolean;
  score?: number;
  reasons?: string[];
  suggestions?: string[];
  error?: string;
}

const VALIDATE_PROMPT = (brandDNA: string) => `你是品牌设计审核专家。下方是该品牌的「品牌 DNA」文档,然后是一张需要审核的图。

【品牌 DNA】
${brandDNA}

请判断这张图是否符合品牌 DNA(配色 / 风格 / 调性 / 视觉语言)。

严格按以下 JSON 格式输出(只返回 JSON,不要 Markdown 围栏,不要解释文字):
{
  "passed": true 或 false,
  "score": 0-100 整数,
  "reasons": ["不符合的具体点 1", "..."],
  "suggestions": ["改进建议 1", "..."]
}

如果完全符合,reasons 可以为空数组。`;

export async function validateBrandAction(
  imageData: string,
  brandDNA: string,
): Promise<ValidateBrandResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }
  if (!imageData) return { success: false, error: '没有图片可校验' };
  if (!brandDNA || brandDNA.trim().length === 0) {
    return { success: false, error: '没有品牌 DNA 可对照' };
  }

  try {
    const dataUri = await resolveImageData(imageData);
    if (!dataUri.startsWith('data:')) {
      return { success: false, error: '图片读取失败' };
    }
    const base64Data = dataUri.split(',')[1];
    const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

    const requestBody = {
      contents: [{
        parts: [
          { inline_data: { mime_type: mimeType, data: base64Data } },
          { text: VALIDATE_PROMPT(brandDNA) },
        ],
      }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        topP: 0.9,
        topK: 32,
        maxOutputTokens: 1024,
      },
    };

    const response = await fetchWithTimeout(getLiteModelEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      kind: 'lite',
    });

    if (!response.ok) {
      const errText = await response.text();
      return { success: false, error: `品牌校验失败 (${response.status}): ${errText.slice(0, 120)}` };
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) return { success: false, error: '模型返回空' };

    const parsed = JSON.parse(text) as {
      passed: boolean;
      score: number;
      reasons?: string[];
      suggestions?: string[];
    };
    return {
      success: true,
      passed: !!parsed.passed,
      score: typeof parsed.score === 'number' ? parsed.score : 0,
      reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [],
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
    };
  } catch (err) {
    console.error('[brand-validate] error:', err);
    return { success: false, error: `校验出错: ${describeFetchError(err, 'lite')}` };
  }
}
