'use server';

// ============================================
// DIGIREPUB SUPERART — 图像识别 Server Action
// 模型：gemini-2.5-flash-lite（轻量高速理解）
// ⚠️ 识别任务不需要生图能力，使用 LITE 模型节省 80% 成本
// ============================================

import { getLiteModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';

export interface DetectedElementRaw {
  id: string;
  label: string;
  labelEn: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface RecognizeResponse {
  success: boolean;
  elements?: DetectedElementRaw[];
  rawText?: string;
  error?: string;
}

const RECOGNIZE_PROMPT = `请分析这张图片，识别画面中所有主要的视觉元素和设计区域。

请以 JSON 格式返回，格式如下（只返回 JSON，不要有其他文字）：
{
  "elements": [
    {
      "label": "元素的中文名称，例如：背景、人物、产品、文字、装饰",
      "labelEn": "English name for prompt use, e.g.: background, person, product packaging, text, decoration",
      "confidence": 0.95,
      "bbox": {
        "x": 0.1,
        "y": 0.05,
        "width": 0.8,
        "height": 0.6
      }
    }
  ]
}

注意：
- bbox 的坐标都是相对值（0到1之间），表示在图片中的位置比例
- x, y 是左上角坐标，width 和 height 是宽度和高度
- 识别 3-8 个最重要的元素，不要过于细碎
- confidence 表示识别置信度（0-1）`;

export async function recognizeImageAction(
  imageBase64: string
): Promise<RecognizeResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }

  // 把 URL 形式自动转成 data URI
  const dataUri = await resolveImageData(imageBase64);
  if (!dataUri.startsWith('data:')) {
    return { success: false, error: '图片读取失败' };
  }
  const base64Data = dataUri.split(',')[1];
  const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

  const requestBody = {
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
          { text: RECOGNIZE_PROMPT },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
      topP: 0.95,
      topK: 32,
      maxOutputTokens: 2048,
    },
  };

  // 使用 LITE 模型端点（替代原来的 IMAGE 模型）
  const endpoint = getLiteModelEndpoint();

  try {
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      kind: 'lite',
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Recognize API Error:', response.status, errorText.substring(0, 300));
      return { success: false, error: `识别请求失败 (${response.status})` };
    }

    const parsed = await response.json();
    const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) {
      return { success: false, error: '识别返回空响应', rawText: '' };
    }

    // 模型直接返回 JSON 文本（responseMimeType 已设 application/json）
    let json: { elements?: Array<{
      label?: string;
      labelEn?: string;
      confidence?: number;
      bbox?: { x?: number; y?: number; width?: number; height?: number };
    }>; } = {};
    try {
      json = JSON.parse(text);
    } catch (e) {
      console.error('[recognize] JSON parse failed:', e, text.substring(0, 200));
      return { success: false, error: '识别返回的 JSON 无法解析', rawText: text };
    }

    const rawList = Array.isArray(json.elements) ? json.elements : [];
    const elements: DetectedElementRaw[] = rawList.map((el, i) => ({
      id: `el-${Date.now()}-${i}`,
      label: el.label || `元素${i + 1}`,
      labelEn: el.labelEn || el.label || `element ${i + 1}`,
      confidence: typeof el.confidence === 'number' ? el.confidence : 0.5,
      bbox: {
        x: el.bbox?.x ?? 0,
        y: el.bbox?.y ?? 0,
        width: el.bbox?.width ?? 1,
        height: el.bbox?.height ?? 1,
      },
    }));

    return { success: true, elements, rawText: text };
  } catch (err) {
    console.error('Recognize error:', err);
    return {
      success: false,
      error: `识别失败: ${describeFetchError(err, 'lite')}`,
    };
  }
}
