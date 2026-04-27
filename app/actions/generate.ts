'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — 图像生成
// 双协议路由：Gemini (默认) 或 OpenAI (gpt-image-2-all)
// ============================================

import {
  getGeminiGenerateEndpoint,
  getOpenAiImagesEndpoint,
  getApiKey,
  isApiKeyConfigured,
  IMAGE_MODELS,
  type ImageModelKey,
} from '@/lib/model-router';
import { resolveImageDataMany } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';

interface GenerateRequest {
  prompt: string;
  referenceImages?: string[];
  aspectRatio?: string;
  imageSize?: string;
  /** 模型选择，默认 gemini-image */
  model?: ImageModelKey;
}

interface GenerateResponse {
  success: boolean;
  imageData?: string;
  textResponse?: string;
  error?: string;
  /** 实际使用的模型(可能跟 request.model 不一样,因 fallback) */
  modelUsed?: ImageModelKey;
  /** 是否走了 fallback。前端用它显示「降级到 X」提示 */
  fallbackReason?: string;
}

export async function generateImageAction(request: GenerateRequest): Promise<GenerateResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 API Key（GEMINI_API_KEY / OPENAI_API_KEY）' };
  }

  const modelKey = request.model || 'gemini-image';
  const cfg = IMAGE_MODELS[modelKey];
  if (!cfg) {
    return { success: false, error: `未知模型: ${modelKey}` };
  }

  // OpenAI(GPT-Image-2)路径:真实尝试,失败/超时 → 自动降级到 Gemini 并把原因塞到响应里
  // 之前的 hotfix 是无脑跳过,导致用户选 GPT-Image-2 实际拿到 Gemini 还不知道 — 不友好
  if (cfg.provider === 'openai') {
    const openaiResult = await generateWithOpenAI(request);
    if (openaiResult.success) {
      return { ...openaiResult, modelUsed: 'gpt-image-2' };
    }
    const reason = openaiResult.error || '未知错误';
    console.warn('[generate] gpt-image-2 失败,自动降级到 gemini-image:', reason);
    const fallback = await generateWithGemini(request);
    if (fallback.success) {
      return {
        ...fallback,
        modelUsed: 'gemini-image',
        fallbackReason: `GPT-Image-2 调用失败(${reason.slice(0, 120)}),已自动切换到 Gemini`,
      };
    }
    return fallback;
  }

  return { ...(await generateWithGemini(request)), modelUsed: 'gemini-image' };
}

// ─── Gemini 实现 ───────────────────────────────
async function generateWithGemini(request: GenerateRequest): Promise<GenerateResponse> {
  try {
    const parts: Array<Record<string, unknown>> = [];

    if (request.referenceImages && request.referenceImages.length > 0) {
      const refs = await resolveImageDataMany(request.referenceImages);
      const maxImages = Math.min(refs.length, 14);
      for (let i = 0; i < maxImages; i++) {
        const img = refs[i];
        if (!img.startsWith('data:')) continue;
        const base64Data = img.split(',')[1];
        const mimeType = img.split(';')[0].split(':')[1] || 'image/jpeg';
        parts.push({ inline_data: { mime_type: mimeType, data: base64Data } });
      }
    }

    // 双保险:Gemini 不严格按 imageConfig.aspectRatio,prompt 文本里也强约束
    const ratioHint = request.aspectRatio ? buildAspectRatioHint(request.aspectRatio) : '';
    const finalPrompt = ratioHint ? `${request.prompt}\n\n${ratioHint}` : request.prompt;
    parts.push({ text: finalPrompt });

    const imageConfig: Record<string, string> = {};
    if (request.aspectRatio) imageConfig.aspectRatio = request.aspectRatio;
    if (request.imageSize) imageConfig.imageSize = request.imageSize;

    const generationConfig: Record<string, unknown> = {
      responseModalities: ['TEXT', 'IMAGE'],
      temperature: 1, topP: 0.95, topK: 40,
    };
    if (Object.keys(imageConfig).length > 0) generationConfig.imageConfig = imageConfig;

    const endpoint = getGeminiGenerateEndpoint(IMAGE_MODELS['gemini-image'].modelId);
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      cache: 'no-store',
      kind: parts.some(p => p.inline_data) ? 'image-edit' : 'image',
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[generate/gemini] API Error:', response.status, errorText);
      return { success: false, error: `API 请求失败 (${response.status}): ${errorText.substring(0, 200)}` };
    }

    const data = await response.json();
    let imageData: string | undefined;
    let textResponse: string | undefined;

    if (data.candidates?.[0]?.content?.parts) {
      for (const part of data.candidates[0].content.parts) {
        if (part.thought === true) continue;
        const imgPart = part.inline_data || part.inlineData;
        if (imgPart) {
          const mime = imgPart.mime_type || imgPart.mimeType || 'image/png';
          imageData = `data:${mime};base64,${imgPart.data}`;
        }
        if (part.text) textResponse = part.text;
      }
    }

    if (!imageData && !textResponse) return { success: false, error: '生成失败：未收到有效响应' };

    // P1-4: Gemini 不严格遵守 aspectRatio,出图后 sharp 校正(偏差 > 5% 才动)
    if (imageData && request.aspectRatio) {
      try {
        imageData = await enforceAspectRatio(imageData, request.aspectRatio);
      } catch (e) {
        console.warn('[generate/gemini] aspect ratio enforce failed,使用原图:', e);
      }
    }

    return { success: true, imageData, textResponse };
  } catch (error) {
    console.error('[generate/gemini]', error);
    return { success: false, error: `生成过程出错: ${describeFetchError(error, 'image')}` };
  }
}

// ─── Aspect ratio 强制对齐 ─────────────────────
// Gemini 实际输出 ratio 和请求 ratio 经常差 5-15%。Cover 模式 resize:保留中心,裁剪边缘。
async function enforceAspectRatio(dataUri: string, targetRatio: string): Promise<string> {
  const sharp = (await import('sharp')).default;
  const m = dataUri.match(/^data:[^;]+;base64,(.+)$/);
  if (!m) return dataUri;
  const buf = Buffer.from(m[1], 'base64');
  const meta = await sharp(buf).metadata();
  const w = meta.width ?? 0, h = meta.height ?? 0;
  if (!w || !h) return dataUri;

  const [tw, th] = targetRatio.split(':').map(Number);
  if (!tw || !th) return dataUri;
  const targetAspect = tw / th;
  const actualAspect = w / h;
  const dev = Math.abs(actualAspect - targetAspect) / targetAspect;
  if (dev <= 0.05) return dataUri;  // 偏差 ≤ 5%,不动

  // Cover 模式裁剪到目标比例(保留较短边的中心区域)
  const desiredW = actualAspect > targetAspect ? Math.round(h * targetAspect) : w;
  const desiredH = actualAspect > targetAspect ? h : Math.round(w / targetAspect);
  const left = Math.round((w - desiredW) / 2);
  const top = Math.round((h - desiredH) / 2);
  const cropped = await sharp(buf)
    .extract({ left, top, width: desiredW, height: desiredH })
    .webp({ quality: 92 })
    .toBuffer();
  console.log(`[generate/gemini] aspect ratio ${actualAspect.toFixed(2)} → ${targetAspect.toFixed(2)},裁剪 ${w}×${h} → ${desiredW}×${desiredH}`);
  return `data:image/webp;base64,${cropped.toString('base64')}`;
}

// ─── OpenAI 实现 (gpt-image-2-all) ──────────────
//
// 走 OpenAI 标准 /v1/images/generations 端点。
// 通过 apiyi 中转的 key 同时支持 Gemini 和 OpenAI 两种协议。
async function generateWithOpenAI(request: GenerateRequest): Promise<GenerateResponse> {
  try {
    // OpenAI size 命名映射（不接受 "1K/2K/4K" 这种）
    const sizeMap: Record<string, string> = {
      '1:1': '1024x1024',
      '4:3': '1280x960',
      '3:4': '960x1280',
      '16:9': '1792x1024',
      '9:16': '1024x1792',
      '3:2': '1536x1024',
      '2:3': '1024x1536',
    };
    const size = sizeMap[request.aspectRatio || '1:1'] || '1024x1024';

    // 注意：gpt-image-2-all 不支持参考图直接编辑（要走 /v1/images/edits 才行）
    // 这里只做纯文生图。如果用户传了参考图，把参考图描述加进 prompt。
    let prompt = request.prompt;
    if (request.referenceImages && request.referenceImages.length > 0) {
      prompt = `${prompt}\n\n[Note: ${request.referenceImages.length} reference image(s) attached but ignored — gpt-image-2-all does not support image-to-image generation. Use Gemini model for that.]`;
    }

    const endpoint = getOpenAiImagesEndpoint();
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getApiKey()}`,
      },
      body: JSON.stringify({
        model: IMAGE_MODELS['gpt-image-2'].modelId,
        prompt,
        n: 1,
        size,
        response_format: 'b64_json',
      }),
      cache: 'no-store',
      kind: 'image',
      // 60s 超时:apiyi 中转的 OpenAI 路径之前有 hang 风险,超时后让上层 fallback 到 Gemini
      timeoutMs: 60_000,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[generate/openai] API Error:', response.status, errorText);
      return { success: false, error: `API 请求失败 (${response.status}): ${errorText.substring(0, 200)}` };
    }

    const data = await response.json();
    // OpenAI 返回 { data: [{ b64_json | url, revised_prompt }] }
    const item = data?.data?.[0];
    if (!item) return { success: false, error: 'OpenAI 返回空数据' };

    let imageData: string | undefined;
    if (item.b64_json) {
      imageData = `data:image/png;base64,${item.b64_json}`;
    } else if (item.url) {
      // 兜底：拿 URL 自己拉
      try {
        const r2 = await fetchWithTimeout(item.url, { kind: 'image', timeoutMs: 30_000 });
        const buf = Buffer.from(await r2.arrayBuffer());
        const mime = r2.headers.get('content-type') || 'image/png';
        imageData = `data:${mime};base64,${buf.toString('base64')}`;
      } catch (e) {
        return { success: false, error: `读取 OpenAI 图片 URL 失败: ${e}` };
      }
    }

    if (!imageData) return { success: false, error: 'OpenAI 未返回图片' };

    return {
      success: true,
      imageData,
      textResponse: item.revised_prompt,
    };
  } catch (error) {
    console.error('[generate/openai]', error);
    return { success: false, error: `生成过程出错: ${describeFetchError(error, 'image')}` };
  }
}

// ─── 比例文本提示生成器 ─────────────────────────
// Gemini 3.1 Flash Image 对 imageConfig.aspectRatio 的遵守不严格,prompt 里也明示一遍
function buildAspectRatioHint(ratio: string): string {
  const map: Record<string, string> = {
    '1:1':  '[OUTPUT FORMAT — STRICT]: square 1:1 image, e.g. 1024×1024 px',
    '4:3':  '[OUTPUT FORMAT — STRICT]: landscape 4:3 image, e.g. 1280×960 px (horizontal)',
    '3:4':  '[OUTPUT FORMAT — STRICT]: portrait 3:4 image, e.g. 960×1280 px (vertical)',
    '16:9': '[OUTPUT FORMAT — STRICT]: landscape 16:9 image, e.g. 1920×1080 px (horizontal, widescreen)',
    '9:16': '[OUTPUT FORMAT — STRICT]: portrait 9:16 image, e.g. 1080×1920 px (vertical, mobile screen / TikTok / Reels — TALLER than wide)',
    '3:2':  '[OUTPUT FORMAT — STRICT]: landscape 3:2 image, e.g. 1536×1024 px (horizontal)',
    '2:3':  '[OUTPUT FORMAT — STRICT]: portrait 2:3 image, e.g. 1024×1536 px (vertical)',
  };
  const desc = map[ratio];
  if (!desc) return `[OUTPUT FORMAT — STRICT]: aspect ratio ${ratio}`;
  return `${desc}. Do NOT output a square 1:1 image. The output canvas MUST match this aspect ratio.`;
}
