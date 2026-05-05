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
import {
  getImageModelEndpoint, getImageModelId, isApiKeyConfigured,
  getOpenAiImageEditEndpoint, getApiKey, IMAGE_MODELS,
  type ImageModelKey,
} from '@/lib/model-router';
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
  /** v3.2:模型路由 — 'gemini-image' 走 separate/merged mask;'gpt-image-2' 走 /v1/images/edits */
  model?: ImageModelKey;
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

// ─── OpenAI /v1/images/edits 路径 ─────────────────
// gpt-image-2-all 用 multipart 收 image+mask+prompt。Mask 约定不同:
//   - Gemini  : 白=编辑、黑=保留
//   - OpenAI  : 透明=编辑、不透明=保留(PNG 的 alpha 通道)
// 这里把 merged 白黑 mask 转成 OpenAI 的 alpha mask
async function whiteBlackToAlphaMask(maskDataUri: string): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const m = maskDataUri.match(/^data:[^;]+;base64,(.+)$/);
  const buf = m ? Buffer.from(m[1], 'base64') : Buffer.from(maskDataUri, 'base64');
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const src = i * 4;
    // 用红通道近似明度;>128 视为编辑区(白)
    const isEdit = data[src] > 128;
    out[i * 4] = 0;
    out[i * 4 + 1] = 0;
    out[i * 4 + 2] = 0;
    out[i * 4 + 3] = isEdit ? 0 : 255;  // 编辑区透明,保留区不透明
  }
  return await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

async function markEditWithOpenAI(request: MarkEditRequest, startedAt: number): Promise<MarkEditResponse> {
  if (!request.maskImage) {
    return { success: false, error: 'GPT-Image-2 需要合并 mask(maskImage),改用 NANO2 或前端确保产出 mergedMaskBase64' };
  }

  // 收集所有 Pin 的参考图(每张参考图都会作为 image[] 塞进 multipart,模型自己融合)
  // OpenAI gpt-image-2 的 image[] 字段支持 1+N:第 1 张是要编辑的画布,后面是参考图
  // 模型会把参考图的纹理/颜色/物件混入 mask 区域,得到"用 ref 的样子改 canvas"的效果
  const refsToFuse: Array<{ buf: Buffer; pinIndex: number }> = [];

  // 拼 prompt:全局 + 每个 region 的指令 + 引用 reference 索引
  const lines: string[] = [];
  if (request.globalInstruction?.trim()) lines.push(request.globalInstruction.trim());
  for (let i = 0; i < request.markedElements.length; i++) {
    const el = request.markedElements[i];
    const ins = (el.instruction || '').trim();
    const tgt = elementTarget(el);
    const refIdx = el.referenceImage ? refsToFuse.length + 1 : 0;
    if (el.referenceImage) {
      // 标号从 1 开始,跟下面 image[] 顺序对齐(image[0] = canvas, image[1..] = refs)
      const refNote = `Use reference image #${refIdx} as the visual style/material/content for this region.`;
      lines.push(`[Region ${i + 1}] ${tgt}: ${ins || refNote} (${refNote})`);
    } else if (ins) {
      lines.push(`[Region ${i + 1}] ${tgt}: ${ins}`);
    }
  }

  const hasRefs = request.markedElements.some(el => el.referenceImage);
  const preamble = hasRefs ? [
    'You will be given: image[0] = the CANVAS to edit, image[1..N] = REFERENCE images to fuse into specific regions.',
    'Edit ONLY the masked (transparent) areas of image[0]. Pull material/texture/style/content from the reference images as instructed below.',
    'Match perspective, scale, and lighting of the unmasked surroundings — do NOT copy the reference verbatim if its perspective differs.',
    'Keep all unmasked pixels and all objects outside the mask EXACTLY identical to image[0].',
  ].join('\n') : [
    'CRITICAL: Make a SURGICAL, MINIMAL edit. Only swap surface material/color/finish as instructed.',
    'You MUST keep ALL of the following EXACTLY identical to the original image:',
    '  - all lighting fixtures, lamps, downlights, LED strips (do NOT add or remove any)',
    '  - the color, intensity, and direction of every light source',
    '  - all objects, furniture, appliances, decorations within the masked area',
    '  - shadows, reflections, and the overall mood/warmth of the scene',
    'Do not "redesign" or "improve" the masked region — only replace the specified surface material.',
    'Match the perspective, scale, and color temperature of the unmasked surroundings.',
  ].join('\n');

  const prompt = lines.length > 0
    ? `${preamble}\n\nInstructions:\n${lines.join('\n')}`
    : `${preamble}\n\nReplace the masked surface as a minimal material swap.`;

  // 原图 + alpha mask 都转 PNG buffer
  // 关键:必须按原图宽高比挑 OpenAI 支持的 size,否则 1024x1024 强制把横图压成方图,
  // 边缘扭曲,光照重渲也跟着跑
  const sharp = (await import('sharp')).default;
  const origUri = await resolveImageData(request.originalImage);
  const origMatch = origUri.match(/^data:[^;]+;base64,(.+)$/);
  const origBuf = origMatch ? Buffer.from(origMatch[1], 'base64') : Buffer.from(origUri, 'base64');

  // 读原图比例,挑最接近的 OpenAI size:1024x1024 / 1536x1024(横) / 1024x1536(竖)
  const meta = await sharp(origBuf).metadata();
  const ow = meta.width ?? 1024, oh = meta.height ?? 1024;
  const ratio = ow / oh;
  let targetW = 1024, targetH = 1024;
  if (ratio > 1.2) { targetW = 1536; targetH = 1024; }
  else if (ratio < 0.83) { targetW = 1024; targetH = 1536; }
  const sizeStr = `${targetW}x${targetH}`;

  // 把原图和 mask 都 resize 到目标尺寸(同步)再发,避免 OpenAI 内部强制压方
  const origPng = await sharp(origBuf)
    .resize(targetW, targetH, { fit: 'fill' })
    .png()
    .toBuffer();
  const maskUri = await resolveImageData(request.maskImage);
  const alphaMaskRaw = await whiteBlackToAlphaMask(maskUri);
  const alphaMask = await sharp(alphaMaskRaw)
    .resize(targetW, targetH, { fit: 'fill' })
    .png()
    .toBuffer();

  // 收集每个 Pin 的参考图,转成 PNG buffer(参考图保持原比例,用 contain + 白底兜底)
  for (let i = 0; i < request.markedElements.length; i++) {
    const el = request.markedElements[i];
    if (!el.referenceImage) continue;
    try {
      const refUri = await resolveImageData(el.referenceImage);
      const refMatch = refUri.match(/^data:[^;]+;base64,(.+)$/);
      const refBuf = refMatch ? Buffer.from(refMatch[1], 'base64') : Buffer.from(refUri, 'base64');
      const refPng = await sharp(refBuf)
        .resize(1024, 1024, { fit: 'inside', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .png()
        .toBuffer();
      refsToFuse.push({ buf: refPng, pinIndex: i });
    } catch (e) {
      errorLog('[mark-edit/openai] reference image resolve failed:', e);
    }
  }

  devLog(`[mark-edit/openai] orig=${ow}x${oh}, target=${sizeStr}, refs=${refsToFuse.length}`);

  const form = new FormData();
  form.append('model', IMAGE_MODELS['gpt-image-2'].modelId);
  form.append('prompt', prompt);
  form.append('n', '1');
  form.append('size', sizeStr);
  form.append('response_format', 'b64_json');
  // image[0] = 要编辑的画布
  form.append('image[]', new Blob([new Uint8Array(origPng)], { type: 'image/png' }), 'canvas.png');
  // image[1..N] = 各 Pin 的参考图,模型用来做"用 ref 的样子改 canvas 对应区域"
  for (let i = 0; i < refsToFuse.length; i++) {
    form.append('image[]', new Blob([new Uint8Array(refsToFuse[i].buf)], { type: 'image/png' }), `ref_${i + 1}.png`);
  }
  form.append('mask', new Blob([new Uint8Array(alphaMask)], { type: 'image/png' }), 'mask.png');

  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 120_000);
    const res = await fetch(getOpenAiImageEditEndpoint(), {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${getApiKey()}` },
      body: form,
      signal: ac.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      const errText = await res.text();
      errorLog('[mark-edit/openai] API Error:', res.status, errText.substring(0, 300));
      return { success: false, error: `GPT-Image-2 编辑失败 (${res.status}): ${errText.slice(0, 200)}` };
    }
    const data = await res.json();
    const item = data?.data?.[0];
    if (!item) return { success: false, error: 'GPT-Image-2 返回空数据' };

    // 拿 AI 输出的 base64
    let aiBuf: Buffer | undefined;
    if (item.b64_json) {
      aiBuf = Buffer.from(item.b64_json, 'base64');
    } else if (item.url) {
      try {
        const r2 = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
        if (!r2.ok) throw new Error(`URL ${r2.status}`);
        aiBuf = Buffer.from(await r2.arrayBuffer());
      } catch (e) {
        return { success: false, error: `读取 GPT-Image-2 输出 URL 失败: ${e instanceof Error ? e.message : 'unknown'}` };
      }
    }
    if (!aiBuf) return { success: false, error: 'GPT-Image-2 未返回图片' };

    // ═══ 安全网：客户端 alpha composite ═══
    // OpenAI 理论上会保留 mask 不透明区域的像素，但实测有 1-2% 漂移（重编码/采样）。
    // 用原 mask 把"非编辑区"强制贴回原图像素，杜绝色温/饱和度漂移。
    //   alphaMask 透明（alpha=0） = 编辑区 → 用 AI 输出
    //   alphaMask 不透明（alpha=255） = 保留区 → 用原 origPng
    let imageData: string;
    try {
      const aiRgba = await sharp(aiBuf)
        .resize(targetW, targetH, { fit: 'fill' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      const origRgba = await sharp(origPng)
        .ensureAlpha()
        .raw()
        .toBuffer();
      const maskRgba = await sharp(alphaMask)
        .ensureAlpha()
        .raw()
        .toBuffer();

      const total = targetW * targetH;
      // 安全检查：三张 raw 长度必须一致，否则跳过 composite
      const expected = total * 4;
      if (aiRgba.length !== expected || origRgba.length !== expected || maskRgba.length !== expected) {
        devLog(`[mark-edit/openai] composite 长度不一致 ai=${aiRgba.length} orig=${origRgba.length} mask=${maskRgba.length}, 跳过 composite`);
        imageData = `data:image/png;base64,${aiBuf.toString('base64')}`;
      } else {
        const composed = Buffer.alloc(expected);
        for (let i = 0; i < total; i++) {
          const off = i * 4;
          // mask alpha < 128 视为编辑区（透明）→ 用 AI；否则用原图
          const useAi = maskRgba[off + 3] < 128;
          const src = useAi ? aiRgba : origRgba;
          composed[off]     = src[off];
          composed[off + 1] = src[off + 1];
          composed[off + 2] = src[off + 2];
          composed[off + 3] = 255;
        }
        const composedPng = await sharp(composed, {
          raw: { width: targetW, height: targetH, channels: 4 },
        }).png().toBuffer();
        imageData = `data:image/png;base64,${composedPng.toString('base64')}`;
      }
    } catch (e) {
      // composite 失败不阻塞主流程，回退到 AI 原始输出
      errorLog('[mark-edit/openai] alpha composite 失败，回退到原始输出:', e);
      imageData = `data:image/png;base64,${aiBuf.toString('base64')}`;
    }

    return {
      success: true,
      imageData,
      textResponse: item.revised_prompt,
      usage: {
        inputBytes: origPng.length + alphaMask.length,
        outputBytes: Math.floor(imageData.length * 0.75),
        durationMs: Date.now() - startedAt,
        parts: 2,
        mode: 'merged-mask',
      },
    };
  } catch (e) {
    errorLog('[mark-edit/openai] error:', e);
    return { success: false, error: e instanceof Error ? e.message : 'GPT-Image-2 出错' };
  }
}

// ─── 主入口 ─────────────────────────────────────

export async function markEditAction(request: MarkEditRequest): Promise<MarkEditResponse> {
  const startedAt = Date.now();

  if (!isApiKeyConfigured()) {
    return { success: false, error: '未配置 API Key' };
  }
  if (!request.markedElements || request.markedElements.length === 0) {
    return { success: false, error: '未标记任何需要编辑的元素' };
  }
  if (request.markedElements.length > 10) {
    return { success: false, error: '最多同时标记 10 个元素' };
  }

  // v3.2:模型路由
  if (request.model === 'gpt-image-2') {
    return await markEditWithOpenAI(request, startedAt);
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
