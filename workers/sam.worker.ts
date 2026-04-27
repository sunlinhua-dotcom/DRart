// ============================================
// SAM (Segment Anything) Web Worker — 真实模型实装
// 优先 SAM2 hiera-base-plus(精度最高,支持 input_boxes / input_points)
// fallback 链:base-plus → small → tiny → SAM1 sam-vit-base
// 第一次加载从 HF CDN 下载,之后浏览器缓存
// 关键:用 AutoModelForMaskGeneration 让 transformers.js 根据 config.model_type
// 自动路由到 Sam2Model(SAM2)或 SamModel(SAM1)
// ============================================

/// <reference lib="webworker" />

type IncomingMsg =
  | { type: 'INIT' }
  | { type: 'ENCODE_IMAGE'; payload: { imageUrl: string } }
  | { type: 'DECODE_POINT'; payload: { realX: number; realY: number; pinId: string } }
  | { type: 'DECODE_BOX'; payload: { box: [number, number, number, number]; pinId: string } };

// 用 unknown 让 TS 不强制结构,实际操作走 any cast
let model: unknown = null;
let processor: unknown = null;
let cachedRawImage: unknown = null;            // 缓存 RawImage
let cachedImageEmbeddings: unknown = null;     // 缓存 image_embeddings(SAM2 用,多层级特征 .0/.1/.2)
let processedImageSize: { w: number; h: number } | null = null;
let loadingPromise: Promise<void> | null = null;
let isSam2 = false;                            // 当前加载的是否是 SAM2(影响推理路径)

async function ensureLoaded(): Promise<void> {
  if (model && processor) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    self.postMessage({ type: 'LOADING' });
    try {
      const transformers = await import('@huggingface/transformers');
      const AutoMaskGenCls = (transformers as unknown as { AutoModelForMaskGeneration: { from_pretrained: (id: string, opts?: object) => Promise<unknown> } }).AutoModelForMaskGeneration;
      const AutoProcessorCls = (transformers as unknown as { AutoProcessor: { from_pretrained: (id: string) => Promise<unknown> } }).AutoProcessor;

      // SAM2.1 优先链(都是 onnx-community ONNX 端口,带 config.json 可被 AutoModel 路由):
      //   base-plus fp16 ≈ 80MB,精度最高 → small fp16 ≈ 35MB → tiny fp16 ≈ 20MB
      // 末尾 fallback 到 SAM1 sam-vit-base(transformers.js v4 已稳定)
      // AutoModelForMaskGeneration 会读 config.model_type 自动选 Sam2Model 或 SamModel
      const candidates: Array<{ id: string; timeoutMs: number; sam2: boolean; dtype: string }> = [
        { id: 'onnx-community/sam2.1-hiera-base-plus-ONNX', timeoutMs: 120_000, sam2: true,  dtype: 'fp16' },
        { id: 'onnx-community/sam2.1-hiera-small-ONNX',     timeoutMs: 90_000,  sam2: true,  dtype: 'fp16' },
        { id: 'onnx-community/sam2.1-hiera-tiny-ONNX',      timeoutMs: 60_000,  sam2: true,  dtype: 'fp16' },
        { id: 'Xenova/sam-vit-base',                        timeoutMs: 60_000,  sam2: false, dtype: 'fp32' },
      ];
      let lastErr: unknown = null;
      for (const c of candidates) {
        try {
          const loadPromise = (async () => {
            processor = await AutoProcessorCls.from_pretrained(c.id);
            model = await AutoMaskGenCls.from_pretrained(c.id, { dtype: c.dtype });
          })();
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`load timeout ${c.timeoutMs}ms`)), c.timeoutMs),
          );
          await Promise.race([loadPromise, timeoutPromise]);
          if (model && processor) {
            isSam2 = c.sam2;
            self.postMessage({ type: 'MODEL_LOADED', modelId: c.id, isSam2: c.sam2 });
            break;
          }
        } catch (e) {
          lastErr = e;
          self.postMessage({
            type: 'MODEL_FALLBACK',
            failed: c.id,
            error: e instanceof Error ? e.message.slice(0, 120) : String(e),
          });
          model = null;
          processor = null;
        }
      }
      if (!model || !processor) {
        throw lastErr instanceof Error ? lastErr : new Error('所有 SAM 模型加载失败');
      }

      self.postMessage({ type: 'READY' });
    } catch (err) {
      self.postMessage({
        type: 'LOAD_FAILED',
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  })();
  return loadingPromise;
}

async function handleEncode(imageDataUrl: string): Promise<void> {
  await ensureLoaded();
  if (!model || !processor) return;

  const transformers = await import('@huggingface/transformers');
  const RawImageCls = (transformers as unknown as { RawImage: { read: (url: string) => Promise<{ width: number; height: number }> } }).RawImage;
  const rawImg = await RawImageCls.read(imageDataUrl);
  cachedRawImage = rawImg;
  processedImageSize = { w: rawImg.width, h: rawImg.height };

  // 对 SAM1 / SAM2 都预先调一次 vision encoder,缓存 embeddings,
  // 后续每次点 / 框时只跑 prompt_encoder + mask_decoder(快 5-10 倍)。
  // - SAM1 SamModel.get_image_embeddings → { image_embeddings, image_positional_embeddings }
  // - SAM2 Sam2Model.get_image_embeddings → { image_embeddings.0, .1, .2 }
  try {
    const procFn = processor as unknown as (img: unknown) => Promise<{ pixel_values: unknown }>;
    const imageInputs = await procFn(rawImg);
    const modelObj = model as { get_image_embeddings?: (i: unknown) => Promise<Record<string, unknown>> };
    if (typeof modelObj.get_image_embeddings === 'function') {
      cachedImageEmbeddings = await modelObj.get_image_embeddings(imageInputs);
      const keys = Object.keys(cachedImageEmbeddings as object);
      console.log('[SAM worker] cached embeddings keys:', keys, 'isSam2=', isSam2);
    } else {
      cachedImageEmbeddings = null;
    }
  } catch (err) {
    console.warn('[SAM worker] encode embeddings failed,fallback to raw-image inference:', err);
    cachedImageEmbeddings = null;
  }

  self.postMessage({ type: 'ENCODE_DONE' });
}

async function runSamInference(
  procOpts: { input_points?: unknown; input_boxes?: unknown; input_labels?: unknown },
  pinId: string,
): Promise<void> {
  if (!model || !processor || !cachedRawImage || !processedImageSize) {
    self.postMessage({ type: 'ERROR', pinId, error: 'SAM 未就绪 / 还未 encode 图像' });
    return;
  }

  try {
    const procFn = processor as unknown as (img: unknown, opts: object) => Promise<{ original_sizes: unknown; reshaped_input_sizes: unknown }>;
    const inputs = await procFn(cachedRawImage, procOpts);

    // SAM2:必须把 cached image_embeddings spread 进 model 输入(多层级 .0/.1/.2)
    // SAM1:直接传 inputs 即可
    const modelArgs = cachedImageEmbeddings
      ? { ...(cachedImageEmbeddings as object), ...(inputs as object) }
      : (inputs as object);

    const modelCallable = model as unknown as (args: object) => Promise<{ pred_masks: unknown; iou_scores: { data: Float32Array } }>;
    const out = await modelCallable(modelArgs);

    const proc2 = processor as unknown as { post_process_masks: (m: unknown, o: unknown, r: unknown) => Promise<Array<{ data: Uint8Array | Int8Array; dims: number[] }>> };
    const masks = await proc2.post_process_masks(
      out.pred_masks,
      inputs.original_sizes,
      inputs.reshaped_input_sizes,
    );

    const maskTensor = masks[0];
    const data = maskTensor.data;
    const dims = maskTensor.dims;
    // SAM 输出 shape 通常是 [batch, num_masks, H, W] 或 [num_masks, H, W],兼容两种
    let numMasks: number, H: number, W: number;
    if (dims.length === 4) { numMasks = dims[1]; H = dims[2]; W = dims[3]; }
    else if (dims.length === 3) { numMasks = dims[0]; H = dims[1]; W = dims[2]; }
    else { numMasks = 1; H = dims[dims.length - 2]; W = dims[dims.length - 1]; }
    const planeSize = H * W;

    const ious = out.iou_scores.data;
    // SAM2 每次返回 3 个候选,统一取 IOU 最高的 — 之前实验过用中位数避免 box mode 的"贪心",
    // 但实测中位数候选经常是几乎全空 mask(0.015%),反而更糟。max IOU 在大多数情况下给出最完整 mask。
    let bestIdx = 0;
    for (let i = 1; i < numMasks; i++) {
      if (ious[i] > ious[bestIdx]) bestIdx = i;
    }

    const maskOut = new Uint8Array(planeSize);
    const offset = bestIdx * planeSize;
    let nonZero = 0;
    for (let i = 0; i < planeSize; i++) {
      const v = data[offset + i];
      if (v) { maskOut[i] = 255; nonZero++; }
    }

    const fillRatio = nonZero / planeSize;
    console.log('[SAM worker] dims', dims, 'numMasks', numMasks, 'best', bestIdx, 'iou', ious[bestIdx], 'fill', (fillRatio * 100).toFixed(2) + '%');

    // Fallback:mask 白像素占比 < 0.3% 才视为分割失败
    // SAM2 对小物体(头像、远景小目标)能精准分割 — 0.3-1% 的精准 mask 是常见的有效结果
    if (fillRatio < 0.003) {
      self.postMessage({
        type: 'MASK_TOO_SMALL',
        pinId,
        fillRatio,
      });
      return;
    }

    // 字段名对齐 SmartCanvas 主线程期望: maskBuffer / maskWidth / maskHeight
    self.postMessage(
      {
        type: 'MASK_GENERATED',
        pinId,
        maskBuffer: maskOut.buffer,
        maskWidth: W,
        maskHeight: H,
      },
      { transfer: [maskOut.buffer] } as never,
    );
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      pinId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = (e: MessageEvent<IncomingMsg>) => {
  const msg = e.data;
  if (msg?.type === 'INIT') return;

  if (msg?.type === 'ENCODE_IMAGE') {
    handleEncode(msg.payload.imageUrl).catch(err => {
      self.postMessage({ type: 'ERROR', error: err instanceof Error ? err.message : String(err) });
    });
  } else if (msg?.type === 'DECODE_POINT') {
    const { realX, realY, pinId } = msg.payload;
    runSamInference({
      input_points: [[[realX, realY]]],
      input_labels: [[1]],
    }, pinId).catch(err => {
      self.postMessage({
        type: 'ERROR', pinId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  } else if (msg?.type === 'DECODE_BOX') {
    // sam-vit-base 支持 input_boxes,严格在框内分割物体
    // 失败时 fallback 到多点(中心 + 4 内偏角)
    const { box, pinId } = msg.payload;  // [x1, y1, x2, y2]
    runSamInference({
      input_boxes: [[[box[0], box[1], box[2], box[3]]]],
    }, pinId).catch(async () => {
      // input_boxes 不被当前模型支持时,降级到多点提示
      const x1 = box[0], y1 = box[1], x2 = box[2], y2 = box[3];
      const cx = Math.round((x1 + x2) / 2);
      const cy = Math.round((y1 + y2) / 2);
      const w = x2 - x1, h = y2 - y1;
      const ix1 = Math.round(x1 + w * 0.25);
      const iy1 = Math.round(y1 + h * 0.25);
      const ix2 = Math.round(x2 - w * 0.25);
      const iy2 = Math.round(y2 - h * 0.25);
      try {
        await runSamInference({
          input_points: [[
            [cx, cy],
            [ix1, iy1], [ix2, iy1],
            [ix1, iy2], [ix2, iy2],
          ]],
          input_labels: [[1, 1, 1, 1, 1]],
        }, pinId);
      } catch (err2) {
        self.postMessage({
          type: 'ERROR', pinId,
          error: err2 instanceof Error ? err2.message : String(err2),
        });
      }
    });
  }
};

// 预热:后台拉模型,不阻塞首屏
ensureLoaded().catch(() => {/* 已通过 LOAD_FAILED 通知主线程 */});

export {};
