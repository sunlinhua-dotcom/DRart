'use server';

/**
 * OCR Action — 使用 Gemini Vision 识别图片中的文字及其位置
 * 返回结构化的文字区域数据，包含内容、位置、样式估计
 */

import { getLiteModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { fetchWithTimeout, describeFetchError } from '@/lib/fetch-with-timeout';

export interface DetectedText {
  id: string;
  text: string;
  /** 归一化坐标 [ymin, xmin, ymax, xmax]，范围 0-1000 */
  bbox: [number, number, number, number];
  /** 估计的字号（相对图片高度的百分比） */
  fontSize: number;
  /** 估计的颜色 */
  color: string;
  /** 估计的字重 */
  fontWeight: 'normal' | 'bold';
  /** 估计的文字对齐 */
  textAlign: 'left' | 'center' | 'right';
}

interface OcrResponse {
  success: boolean;
  texts?: DetectedText[];
  error?: string;
}

export async function ocrDetectAction(imageBase64: string): Promise<OcrResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 API Key' };
  }

  try {
    const dataUri = await resolveImageData(imageBase64);
    if (!dataUri.startsWith('data:')) {
      return { success: false, error: '图片读取失败' };
    }
    const base64Data = dataUri.split(',')[1];
    const mimeType = dataUri.split(';')[0].split(':')[1] || 'image/jpeg';

    const prompt = `你是一个精准的OCR系统。请识别图片中所有可见的文字/标题/标语/品牌名，
对每一段文字返回以下JSON格式：
{
  "texts": [
    {
      "text": "识别到的文字内容",
      "bbox": [ymin, xmin, ymax, xmax],
      "fontSize": 预估字号（以图片高度百分比 0-100），
      "color": "文字颜色 hex",
      "fontWeight": "normal 或 bold",
      "textAlign": "left、center 或 right"
    }
  ]
}

坐标要求：
- bbox 使用归一化坐标，范围 0-1000
- 坐标格式严格使用 [ymin, xmin, ymax, xmax]，每个值 0-1000
- 不要识别完全无意义的杂色噪点或装饰花纹
- 如果图中没有任何文字，返回 { "texts": [] }

只返回 JSON，不要任何解释、Markdown 围栏或多余文字。`;

    const requestBody = {
      contents: [
        {
          parts: [
            { inline_data: { mime_type: mimeType, data: base64Data } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        topP: 0.95,
        topK: 32,
        maxOutputTokens: 4096,
      },
    };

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
      return { success: false, error: `OCR API 错误 (${response.status}): ${errText.substring(0, 200)}` };
    }

    const data = await response.json();
    const textContent = data.candidates?.[0]?.content?.parts
      ?.filter((p: { thought?: boolean }) => !p.thought)
      ?.find((p: { text?: string }) => p.text)?.text;

    if (!textContent) {
      return { success: true, texts: [] };
    }

    const parsed = JSON.parse(textContent);
    const texts: DetectedText[] = (parsed.texts || []).map(
      (t: { text: string; bbox: [number, number, number, number]; fontSize: number; color: string; fontWeight: string; textAlign: string }, i: number) => ({
        id: `txt-${Date.now()}-${i}`,
        text: t.text,
        bbox: t.bbox,
        fontSize: t.fontSize || 5,
        color: t.color || '#ffffff',
        fontWeight: t.fontWeight === 'bold' ? 'bold' : 'normal',
        textAlign: t.textAlign || 'center',
      })
    );

    return { success: true, texts };
  } catch (error) {
    console.error('OCR error:', error);
    return {
      success: false,
      error: `OCR 失败: ${describeFetchError(error, 'lite')}`,
    };
  }
}
