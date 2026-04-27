'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — Inpaint / Erase / Replace
// 模型：IMAGE 角色（gemini-3.1-flash-image-preview）
// 支持：语义擦除、语义替换（图生图）
// ============================================

import { getImageModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';

export interface InpaintRequest {
  originalImage: string;            // 原图 base64 data URI 或 /api/images URL
  mode: 'erase' | 'replace' | 'repaint';  // 擦除 / 替换 / 重绘
  /** 要操作的元素的中文/英文描述（用于 prompt） */
  element?: string;
  /** 兼容字段：从 ElementActionPanel 传入的中文 label */
  elementLabel?: string;
  /** 替换模式下的参考图（图生图） */
  replacementImage?: string;
  /** 自由 prompt（默认走对应 mode 的模板） */
  prompt?: string;
}

export interface InpaintResponse {
  success: boolean;
  imageData?: string;
  textResponse?: string;
  error?: string;
}

function extractBase64(dataUri: string): { data: string; mimeType: string } {
  if (dataUri.includes(',')) {
    const [meta, data] = dataUri.split(',');
    const mimeType = meta.includes('data:') ? meta.split(';')[0].split(':')[1] : 'image/jpeg';
    return { data: data || '', mimeType: mimeType || 'image/jpeg' };
  }
  return { data: dataUri, mimeType: 'image/jpeg' };
}

function buildSemanticPrompt(request: InpaintRequest): string {
  const element = request.element || 'the marked area';
  switch (request.mode) {
    case 'replace':
      // 替换模式：要求基于参考图替换元素
      return `Using the provided original image and the reference image, replace the "${element}" in the original with the content from the reference image. Blend it naturally — match lighting, perspective, color tone, and edge quality. Keep all other parts of the original image unchanged.`;

    case 'erase':
      // 移除模式
      return `Using the provided image, remove the "${element}" completely. Fill the area naturally with the surrounding background. Keep everything else in the image exactly the same, preserving the original style, lighting, and composition.`;

    default:
      return request.prompt;
  }
}

export async function inpaintImageAction(request: InpaintRequest): Promise<InpaintResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }

  const origUri = await resolveImageData(request.originalImage);
  const { data: origData, mimeType: origMime } = extractBase64(origUri);

  // 构建 parts：原图在前，prompt 在后（官方规范）
  const parts: Record<string, unknown>[] = [
    { inline_data: { mime_type: origMime, data: origData } },
  ];

  // 替换模式：同时传入替换元素图
  if (request.mode === 'replace' && request.replacementImage) {
    const replUri = await resolveImageData(request.replacementImage);
    const { data: replData, mimeType: replMime } = extractBase64(replUri);
    parts.push({ inline_data: { mime_type: replMime, data: replData } });
  }

  // 构建语义掩码 prompt
  const textPrompt = buildSemanticPrompt(request);
  parts.push({ text: textPrompt });

  const requestBody = {
    contents: [{ parts }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      temperature: 1,
      topP: 0.95,
      topK: 40,
    },
  };

  try {
    const endpoint = getImageModelEndpoint();
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      kind: 'image-edit',
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[inpaint] API Error:', response.status, errorText);
      return { success: false, error: `Inpaint 请求失败 (${response.status}): ${errorText.substring(0, 200)}` };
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

    if (!imageData) {
      return { success: false, error: textResponse || 'Inpaint 失败：未收到有效图片' };
    }

    return { success: true, imageData, textResponse };
  } catch (error) {
    console.error('[inpaint] error:', error);
    return { success: false, error: `Inpaint 出错: ${describeFetchError(error, 'image-edit')}` };
  }
}
