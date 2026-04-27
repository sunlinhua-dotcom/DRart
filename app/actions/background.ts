'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — 背景操作
// 支持：背景移除、背景替换、画布扩展(Outpainting)、
//       智能擦除(Inpainting)、风格迁移
// 模型：IMAGE 角色（gemini-3.1-flash-image-preview）
// ============================================

import { getImageModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';
import { devLog } from '@/lib/log';

interface BackgroundRequest {
  imageData: string;     // base64 完整 data URI
  action: 'remove' | 'replace' | 'outpaint' | 'erase' | 'style';
  // 背景替换场景描述
  scenePrompt?: string;
  // Outpainting 方向和扩展比例（0-1，如 0.3 表示扩展 30%）
  expandDirection?: 'left' | 'right' | 'top' | 'bottom' | 'all';
  expandRatio?: number;
  // 擦除：自然语言描述要擦除的区域（或提供 mask 区域坐标）
  erasePrompt?: string;
  // 风格迁移
  stylePrompt?: string;
  // 宽高比
  aspectRatio?: string;
}

interface BackgroundResponse {
  success: boolean;
  imageData?: string;   // base64 完整 data URI
  textResponse?: string;
  error?: string;
}

// ─── Prompt 工厂 ───────────────────────
function buildPrompt(req: BackgroundRequest): string {
  switch (req.action) {
    case 'remove':
      return [
        '请将这张图片的背景完全移除，替换为纯白色(#FFFFFF)背景。',
        '要求：',
        '- 精确保留主体的所有细节、边缘和光影',
        '- 处理好头发、毛发、透明/半透明物体的边缘',
        '- 保持主体的原始色彩和亮度不变',
        '- 背景必须是纯白色，没有任何杂色或阴影残留',
      ].join('\n');

    case 'replace':
      return [
        `请将这张图片的背景替换为：${req.scenePrompt || '专业摄影棚白底'}。`,
        '要求：',
        '- 完整保留主体（人物/物体/产品）的形态、比例、细节、色彩和光影',
        '- 主体边缘要与新背景自然融合，无明显抠图痕迹',
        '- 新背景的光照方向、色温、明暗要与主体协调',
        '- 不要改动主体本身，只替换背景',
      ].join('\n');

    case 'outpaint': {
      const direction = req.expandDirection || 'all';
      const ratio = req.expandRatio ?? 0.3;
      const ratioPct = Math.round(ratio * 100);
      const dirText: Record<string, string> = {
        left: '向左',
        right: '向右',
        top: '向上',
        bottom: '向下',
        all: '向四周均匀',
      };
      return [
        `请基于这张图片做 Outpainting（画布扩展），${dirText[direction] || '向四周'}扩展约 ${ratioPct}%。`,
        '要求：',
        '- 保留原图全部内容，原图位置不变',
        '- 在扩展区域生成与原图风格、光照、构图、纹理一致的延续内容',
        '- 物体被原图边界裁切的部分要补全（人/物/景的合理延续）',
        '- 整张图最终看起来像是原本就拍/画到这个尺寸',
      ].join('\n');
    }

    case 'erase':
      return [
        `请将这张图片中的「${req.erasePrompt || '指定元素'}」完全擦除。`,
        '要求：',
        '- 用周围背景的纹理、色彩、光影自然填补被擦除的位置',
        '- 不要在擦除区留下模糊、变形、阴影残留或明显的接缝',
        '- 图片中其他元素全部保持不变（构图/主体/色调/光线）',
      ].join('\n');

    case 'style':
      return [
        `请保留这张图片的主体内容、构图与所有元素，仅将整体视觉风格转换为：${req.stylePrompt || '更精致的商业摄影质感'}。`,
        '要求：',
        '- 主体的位置、形态、识别度完全保留',
        '- 风格变化体现在色调、光影、笔触、质感、后期处理上',
        '- 不要替换、移除或新增任何主体或道具',
      ].join('\n');

    default:
      return req.scenePrompt || req.erasePrompt || req.stylePrompt || '请优化这张图片的背景。';
  }
}

export async function backgroundAction(
  request: BackgroundRequest
): Promise<BackgroundResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 API Key' };
  }

  try {
    // 把 imageData 规整成 data URI（自动处理 /api/images/xxx URL → base64）
    const dataUri = await resolveImageData(request.imageData);
    if (!dataUri || !dataUri.startsWith('data:')) {
      return { success: false, error: '图片读取失败：无法解析 imageData' };
    }
    const base64Data = dataUri.split(',')[1];
    const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

    const prompt = buildPrompt(request);

    const parts: Array<Record<string, unknown>> = [
      {
        inline_data: {
          mime_type: mimeType,
          data: base64Data,
        },
      },
      { text: prompt },
    ];

    const generationConfig: Record<string, unknown> = {
      responseModalities: ['TEXT', 'IMAGE'],
      temperature: 1,
      topP: 0.95,
      topK: 40,
    };

    // Outpainting 需要调整宽高比
    if (request.action === 'outpaint' && request.aspectRatio) {
      generationConfig.imageConfig = {
        aspectRatio: request.aspectRatio,
      };
    }

    const requestBody = {
      contents: [{ parts }],
      generationConfig,
    };

    const endpoint = getImageModelEndpoint();
    devLog(`[background] action=${request.action}, prompt preview: ${prompt.substring(0, 80)}...`);

    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      kind: 'image-edit',
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[background] API Error:', response.status, errorText);
      return {
        success: false,
        error: `API 请求失败 (${response.status}): ${errorText.substring(0, 200)}`,
      };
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
        if (part.text) {
          textResponse = part.text;
        }
      }
    }

    if (!imageData) {
      return {
        success: false,
        error: textResponse || '处理失败：未收到有效图片',
      };
    }

    devLog(`[background] action=${request.action} success`);
    return { success: true, imageData, textResponse };
  } catch (error) {
    console.error('[background] error:', error);
    return {
      success: false,
      error: `处理出错: ${describeFetchError(error, 'image-edit')}`,
    };
  }
}
