'use server';

// ============================================
// DIGIREPUB SUPERART Server Action — Mark Edit (M3.3 重写)
// 一次提交多个标记点 + 指令,模型批量执行像素级修改
// 模型:IMAGE 角色 + 多 inline_data parts
//
// 三种模式(mode):
//   - 'separate-masks' (默认,M3.3 新增) — 每个 Pin 一组 (text + 局部 mask),token 最省
//   - 'merged-mask'    (旧版) — 所有 Pin 合并一张大 mask,1× API
//   - 'independent'    (单 Pin 调用) — 调用方自己循环 N 次单 Pin 调本函数
// ============================================

import https from 'https';
import { getImageModelEndpoint, getImageModelId, isApiKeyConfigured } from '@/lib/model-router';
import { resolveImageData } from '@/lib/resolve-image';
import { devLog, errorLog } from '@/lib/log';

export interface MarkedElement {
  id?: string;
  /** 标记的对象名(来自 LITE 识别或用户填写) */
  objectName?: string;
  objectNameZh?: string;
  /** 兼容历史字段:标号 / 标签 / 英文标签 */
  markNumber?: number;
  label?: string;
  labelEn?: string;
  /** 中心点(图像归一化坐标 0-1) */
  rx?: number;
  ry?: number;
  /** 框选模式时的右下角坐标(可选) */
  regionRx2?: number;
  regionRy2?: number;
  /** 用户输入的修改指令 */
  instruction?: string;
  /** 可选:参考图(图生图模式) */
  referenceImage?: string;
  /** M3.3 新增:该 Pin 的局部 mask(256×256 webp dataURI),走 separate-masks 模式时用 */
  localMaskImage?: string;
}

export interface MarkEditRequest {
  originalImage: string;
  markedElements: MarkedElement[];
  /** 全局指令(可选,作用于所有标记) */
  globalInstruction?: string;
  /** 旧版:合并 mask(白=编辑区,黑=保留区) */
  maskImage?: string;
  /** M3.3:显式指定模式;不传则自动:任一 element 有 localMaskImage → separate-masks;有 maskImage → merged-mask */
  mode?: 'separate-masks' | 'merged-mask';
}

export interface MarkEditResponse {
  success: boolean;
  imageData?: string;
  textResponse?: string;
  error?: string;
  /** M3.3:本次调用的 token 细目(用于 usage_records) */
  usage?: {
    inputBytes: number;
    outputBytes: number;
    durationMs: number;
    parts: number;
    mode: 'separate-masks' | 'merged-mask';
  };
}

function nativePost(url: string, body: string): Promise<{ status: number; data: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeout: 120000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode || 0, data }));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Mark 编辑请求超时(120s)'));
    });
    req.write(body);
    req.end();
  });
}

function extractBase64(dataUri: string): { data: string; mimeType: string } {
  if (dataUri.includes(',')) {
    const [meta, data] = dataUri.split(',');
    const mimeType = meta.includes('data:') ? meta.split(';')[0].split(':')[1] : 'image/jpeg';
    return { data: data || '', mimeType: mimeType || 'image/jpeg' };
  }
  return { data: dataUri, mimeType: 'image/jpeg' };
}

function regionDescriptor(el: MarkedElement): string {
  const rx = el.rx ?? 0.5;
  const ry = el.ry ?? 0.5;
  if (el.regionRx2 !== undefined && el.regionRy2 !== undefined) {
    return `region [${rx.toFixed(3)},${ry.toFixed(3)}]→[${el.regionRx2.toFixed(3)},${el.regionRy2.toFixed(3)}]`;
  }
  return `point [${rx.toFixed(3)},${ry.toFixed(3)}]`;
}

function elementTarget(el: MarkedElement): string {
  if (el.objectName) return `the "${el.objectName}"`;
  if (el.label) return `the "${el.label}"`;
  return 'the marked spot';
}

// ─── 共同前缀(只发一次,§1.2 token 优化) ─────────

const COMMON_PROMPT_PREFIX = [
  'Edit the provided image according to the instructions below.',
  'Preserve everything else (subject, composition, lighting, style) exactly.',
  'Each region has its own mask; edits MUST be confined to the WHITE pixels of that region\'s mask.',
  'Pixels outside any mask must remain pixel-identical to the original.',
].join('\n');

// ─── parts 构建 ─────────────────────────────────

async function buildSeparateMasksParts(req: MarkEditRequest): Promise<{
  parts: Record<string, unknown>[];
  inputBytes: number;
}> {
  const parts: Record<string, unknown>[] = [];
  let inputBytes = 0;

  // 1. 共同前缀
  const lines: string[] = [COMMON_PROMPT_PREFIX];
  if (req.globalInstruction?.trim()) lines.push(`\n[Global]: ${req.globalInstruction.trim()}`);
  parts.push({ text: lines.join('\n') });

  // 2. 原图(用 1024 preview 已经在 resolve-image.ts 里压过)
  const origUri = await resolveImageData(req.originalImage);
  const { data: origData, mimeType: origMime } = extractBase64(origUri);
  parts.push({ text: '[Original Image to Edit]:' });
  parts.push({ inline_data: { mime_type: origMime, data: origData } });
  inputBytes += origData.length;

  // 3. 每个 Pin 一组 (mask + text + 可选 reference)
  for (let i = 0; i < req.markedElements.length; i++) {
    const el = req.markedElements[i];
    parts.push({ text: `\n[Region ${i + 1}] ${regionDescriptor(el)} on ${elementTarget(el)}` });

    // 局部 mask
    if (el.localMaskImage) {
      const maskUri = await resolveImageData(el.localMaskImage);
      const { data: maskData, mimeType: maskMime } = extractBase64(maskUri);
      parts.push({ text: 'mask (white = edit zone, black = preserve):' });
      parts.push({ inline_data: { mime_type: maskMime, data: maskData } });
      inputBytes += maskData.length;
    }

    // 参考图(替换型 instruction)
    if (el.referenceImage) {
      const refUri = await resolveImageData(el.referenceImage);
      const { data: refData, mimeType: refMime } = extractBase64(refUri);
      parts.push({ text: 'reference (replace target with this):' });
      parts.push({ inline_data: { mime_type: refMime, data: refData } });
      inputBytes += refData.length;
    }

    // 文字指令
    parts.push({ text: `instruction: ${(el.instruction || '').trim() || '(replace with reference)'}` });
  }

  return { parts, inputBytes };
}

async function buildMergedMaskParts(req: MarkEditRequest): Promise<{
  parts: Record<string, unknown>[];
  inputBytes: number;
}> {
  const parts: Record<string, unknown>[] = [];
  let inputBytes = 0;

  parts.push({ text: COMMON_PROMPT_PREFIX });

  const origUri = await resolveImageData(req.originalImage);
  const { data: origData, mimeType: origMime } = extractBase64(origUri);
  parts.push({ text: '[Original Image to Edit]:' });
  parts.push({ inline_data: { mime_type: origMime, data: origData } });
  inputBytes += origData.length;

  // 处理参考图
  for (const el of req.markedElements) {
    if (el.referenceImage) {
      const refUri = await resolveImageData(el.referenceImage);
      const { data: refData, mimeType: refMime } = extractBase64(refUri);
      parts.push({ text: `[Reference for ${el.objectName || 'target'}]:` });
      parts.push({ inline_data: { mime_type: refMime, data: refData } });
      inputBytes += refData.length;
    }
  }

  // 合并 mask
  if (req.maskImage) {
    const maskUri = await resolveImageData(req.maskImage);
    const { data: maskData, mimeType: maskMime } = extractBase64(maskUri);
    parts.push({ text: '[Combined Mask - WHITE = edit, BLACK = preserve]:' });
    parts.push({ inline_data: { mime_type: maskMime, data: maskData } });
    inputBytes += maskData.length;
  }

  // 文字指令(逐 element 列出)
  const textLines: string[] = ['[Per-region instructions]:'];
  if (req.globalInstruction?.trim()) textLines.unshift(`[Global]: ${req.globalInstruction.trim()}`);
  req.markedElements.forEach((el, i) => {
    textLines.push(`#${i + 1} at ${regionDescriptor(el)} on ${elementTarget(el)}: ${(el.instruction || '').trim() || '(see reference)'}`);
  });
  parts.push({ text: textLines.join('\n') });

  return { parts, inputBytes };
}

// ─── 主入口 ─────────────────────────────────────

export async function markEditAction(request: MarkEditRequest): Promise<MarkEditResponse> {
  const startedAt = Date.now();

  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 GEMINI_API_KEY' };
  }
  if (!request.markedElements || request.markedElements.length === 0) {
    return { success: false, error: '未标记任何需要编辑的元素' };
  }
  if (request.markedElements.length > 10) {
    return { success: false, error: '最多同时标记 10 个元素' };
  }

  // 决定模式
  let mode: 'separate-masks' | 'merged-mask';
  if (request.mode) {
    mode = request.mode;
  } else if (request.markedElements.some(el => el.localMaskImage)) {
    mode = 'separate-masks';
  } else if (request.maskImage) {
    mode = 'merged-mask';
  } else {
    mode = 'separate-masks';  // 没有 mask 时也走 separate(text-only,只是 prompt 分区)
  }

  devLog(`[mark-edit] mode=${mode}, elements=${request.markedElements.length}`);

  const { parts, inputBytes } = mode === 'separate-masks'
    ? await buildSeparateMasksParts(request)
    : await buildMergedMaskParts(request);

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
    const url = getImageModelEndpoint();
    const { status, data } = await nativePost(url, JSON.stringify(requestBody));
    if (status < 200 || status >= 300) {
      errorLog('[mark-edit] API Error:', status, data.substring(0, 300));
      return { success: false, error: `Mark 编辑请求失败 (${status})` };
    }
    const parsed = JSON.parse(data);
    let imageData: string | undefined;
    let textResponse: string | undefined;
    if (parsed.candidates?.[0]?.content?.parts) {
      for (const part of parsed.candidates[0].content.parts) {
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
      return { success: false, error: textResponse || 'Mark 编辑失败:未收到有效图片' };
    }
    void getImageModelId;
    const outputBytes = imageData ? Math.floor(imageData.length * 0.75) : 0;  // base64 → bytes
    return {
      success: true,
      imageData,
      textResponse,
      usage: {
        inputBytes,
        outputBytes,
        durationMs: Date.now() - startedAt,
        parts: parts.length,
        mode,
      },
    };
  } catch (error) {
    errorLog('[mark-edit] error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Mark 编辑出错',
    };
  }
}
