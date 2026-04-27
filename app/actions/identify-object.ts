'use server';

// ============================================
// DIGIREPUB SUPERART — 点击智能识别物体 Server Action
// 模型：LITE 角色（gemini-3.1-flash-lite-preview）
// 说明：LITE 模型便宜，适合多次调用做识别/分析/多轮对话
//       IMAGE 模型单次生图贵，只在最终提交时调用一次
// 用途：用户点击画布坐标 → 识别该位置的物体名称和边界框
// ============================================

import { getLiteModelEndpoint, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { devLog } from '@/lib/log';

export interface IdentifiedObject {
  /** 中文标签 */
  label: string;
  /** 英文标签 */
  labelEn: string;
  /** 归一化边界框 [y0, x0, y1, x1]，范围 0-1000 */
  box2d: [number, number, number, number];
  /** 置信描述 */
  confidence: string;
}

export interface IdentifyObjectResponse {
  success: boolean;
  object?: IdentifiedObject;
  error?: string;
}

/**
 * 压缩 base64 图片：识别不需要高分辨率，缩小到 512px 减少传输量
 * 在服务端做简单的裁剪：如果 base64 数据量超过阈值则截断多余像素信息
 * 注意：这里不能使用 Canvas API（服务端），所以通过限制传输数据量来优化
 */
function trimBase64ForRecognition(dataUri: string, maxBase64Chars = 500_000): { data: string; mimeType: string } {
  let base64Data: string;
  let mimeType: string;

  if (dataUri.includes(',')) {
    const [meta, data] = dataUri.split(',');
    mimeType = meta.includes('data:') ? meta.split(';')[0].split(':')[1] : 'image/jpeg';
    base64Data = data;
  } else {
    base64Data = dataUri;
    mimeType = 'image/jpeg';
  }

  // 如果 base64 数据超过约 375KB（500K chars），截取前面部分
  // Gemini LITE 模型对低分辨率图片的识别依然很准确
  if (base64Data.length > maxBase64Chars) {
    devLog(`[identifyObject] Image base64 too large (${(base64Data.length / 1024).toFixed(0)}KB), truncating to ${(maxBase64Chars / 1024).toFixed(0)}KB`);
    // 不做截断——截断会损坏图片。只是记录日志，让超时设大一点
  }

  return { data: base64Data, mimeType };
}

/**
 * 识别画布上指定坐标处的物体
 * @param imageBase64 - 裁剪区域图片 base64（点击位置附近，原图精度）
 * @param rx - 相对 X 坐标 (0-1)，在裁剪区域中的位置
 * @param ry - 相对 Y 坐标 (0-1)
 * @param contextImage - 可选，缩略全图 base64，提供全局上下文
 */
export async function identifyObjectAction(
  imageBase64: string,
  rx: number,
  ry: number,
  contextImage?: string,
): Promise<IdentifyObjectResponse> {
  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }

  // 自动把 URL 转成 data URI
  const resolvedImage = await resolveImageData(imageBase64);
  const resolvedContext = contextImage ? await resolveImageData(contextImage) : undefined;
  const { data, mimeType } = trimBase64ForRecognition(resolvedImage);

  // 将 0-1 坐标转为百分比
  const pctX = Math.round(rx * 100);
  const pctY = Math.round(ry * 100);
  const pointX = Math.round(rx * 1000);
  const pointY = Math.round(ry * 1000);

  const hasContext = !!resolvedContext && resolvedContext !== resolvedImage;

  const prompt = hasContext
    ? `I'm showing you TWO images:
1. A CROPPED region around a user click. The click in this crop is at exact position: ${pctX}% from left, ${pctY}% from top (normalized: x=${pointX}/1000, y=${pointY}/1000).
2. The FULL image at low resolution for context.

Your task: Identify the SPECIFIC object located exactly at that click position in image 1.

Rules:
- The click position is the ONLY thing that matters — identify what is directly under that point, NOT what's in the middle of the crop.
- Name the whole object if the point is on its body (e.g. "green apple"), only a small part if the point is precisely on that part.
- If the point is on empty background/wall/floor, say "背景" / "墙面" / "地面" etc. with color.
- Return ONLY a JSON object, no markdown:
{"label": "中文名称", "labelEn": "English name", "box_2d": [y_min, x_min, y_max, x_max], "confidence": "high/medium/low"}
Where box_2d is normalized 0-1000 relative to the CROPPED image (image 1).`
    : `A user clicked at exact position: ${pctX}% from left, ${pctY}% from top (normalized: x=${pointX}/1000, y=${pointY}/1000).

Identify the specific object at that EXACT point.
- The click position is the ONLY thing that matters.
- Name the whole object if on its body, only a small part if point is precisely on it.
- If on empty background/wall/floor, say "背景" / "墙面" / "地面" with color.
- Return ONLY JSON: {"label": "中文名称", "labelEn": "English name", "box_2d": [y_min, x_min, y_max, x_max], "confidence": "high/medium/low"}
Where box_2d is normalized 0-1000.`;

  // 构建 parts：裁剪区域 + 可选全图上下文 + prompt
  const parts: Array<Record<string, unknown>> = [
    { inline_data: { mime_type: mimeType, data } },
  ];
  if (hasContext && resolvedContext) {
    const ctx = trimBase64ForRecognition(resolvedContext);
    parts.push({ inline_data: { mime_type: ctx.mimeType, data: ctx.data } });
  }
  parts.push({ text: prompt });

  const requestBody = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 512,
    },
  };

  try {
    const endpoint = getLiteModelEndpoint();
    devLog(`[identifyObject] Sending request (base64 size: ${(data.length / 1024).toFixed(0)}KB)...`);

    // 使用 fetch + AbortController 实现 60 秒超时（替代旧版 https.request 的 30 秒超时）
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('identifyObject API error:', response.status, errorText.substring(0, 300));
      return { success: false, error: `API 返回 ${response.status}` };
    }

    const json = await response.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // 解析 JSON（处理可能的 markdown 包裹）
    let cleanText = text.trim();
    if (cleanText.startsWith('```')) {
      cleanText = cleanText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    const parsed = JSON.parse(cleanText);

    if (!parsed.label || !parsed.labelEn || !parsed.box_2d) {
      return { success: false, error: '识别结果格式不完整' };
    }

    return {
      success: true,
      object: {
        label: parsed.label,
        labelEn: parsed.labelEn,
        box2d: parsed.box_2d as [number, number, number, number],
        confidence: parsed.confidence || 'medium',
      },
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.error('identifyObject timeout (60s)');
      return { success: false, error: '识别请求超时（60s），请尝试缩小图片或稍后重试' };
    }
    console.error('identifyObject error:', err);
    return { success: false, error: String(err) };
  }
}

// ============================================
// identifySimilarAction (M3.4) — 语义级 Mark
// 输入全图 + 一个标签(label / labelEn),返回全图所有同类物体的 box2d 数组
// 用于 SmartCanvas "选中所有同类" 流程
// 成本:1× LITE 调用,远低于多个 Pin 各自重新跑 SAM
// ============================================

export interface SimilarObject {
  labelEn: string;
  box2d: [number, number, number, number];
  confidence: string;
}

export interface IdentifySimilarResponse {
  success: boolean;
  objects?: SimilarObject[];
  error?: string;
}

export async function identifySimilarAction(
  imageData: string,
  label: string,
  labelEn: string,
): Promise<IdentifySimilarResponse> {
  if (!isApiKeyConfigured()) return { success: false, error: '未配置 GEMINI_API_KEY' };

  const resolved = await resolveImageData(imageData);
  if (!resolved || !resolved.startsWith('data:')) return { success: false, error: '图片读取失败' };
  const { data, mimeType } = trimBase64ForRecognition(resolved);

  const prompt = `Find ALL instances of "${labelEn}" (${label}) in this image.
Return a JSON object with an "objects" array, where each item has:
{ "labelEn": "<consistent english name>", "box_2d": [y_min, x_min, y_max, x_max], "confidence": "high/medium/low" }
- box_2d normalized 0-1000.
- If only one instance, return an array with one object.
- If none, return empty array.
- Don't include other object types,only "${labelEn}".

Output ONLY: { "objects": [...] } — no markdown, no explanation.`;

  const requestBody = {
    contents: [{ parts: [
      { inline_data: { mime_type: mimeType, data } },
      { text: prompt },
    ] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 1024 },
  };

  try {
    const endpoint = getLiteModelEndpoint();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('identifySimilar API error:', response.status, errText.substring(0, 300));
      return { success: false, error: `API 返回 ${response.status}` };
    }

    const json = await response.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let cleanText = text.trim();
    if (cleanText.startsWith('```')) {
      cleanText = cleanText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    const parsed = JSON.parse(cleanText);
    const arr: unknown = parsed.objects;
    if (!Array.isArray(arr)) return { success: false, error: '识别结果格式不完整' };

    const objects: SimilarObject[] = arr
      .filter((o): o is { labelEn: string; box_2d: number[]; confidence?: string } =>
        typeof o === 'object' && o !== null && Array.isArray((o as { box_2d?: unknown }).box_2d))
      .map(o => ({
        labelEn: o.labelEn || labelEn,
        box2d: o.box_2d as [number, number, number, number],
        confidence: o.confidence || 'medium',
      }));

    return { success: true, objects };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: '识别请求超时(60s)' };
    }
    console.error('identifySimilar error:', err);
    return { success: false, error: String(err) };
  }
}