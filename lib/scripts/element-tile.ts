// ============================================
// element-tile.ts (M4.3) — 元素分离 + 4K 白底平铺
// 用户上传一张图 → LITE 识别多个物体 → 每个物体 prompt 抠图 →
// 输出一张 4096×4096 白底图,N 个抠出的元素自动布局
// 此脚本不调 IMAGE 模型(纯 LITE + 后端 sharp 合成),credits 极低
// ============================================

import 'server-only';
import type { OverlayOptions } from 'sharp';
import { registerScript, type SmartScript, type ScriptProgress } from './index';

interface ElementTileInput {
  imageData: string;      // base64 dataURI
}

const script: SmartScript<ElementTileInput> = {
  id: 'element-tile',
  name: '元素分离平铺',
  category: 'utility',
  description: '识别图中所有显著物体,分离后铺到 4K 白底画布上(适合做 lookbook / 道具列表)',
  inputSpec: {
    fields: [
      { name: 'imageData', label: '原图', type: 'image', required: true },
    ],
  },
  estimatedCredits: () => 0.005,    // 1× LITE,极便宜
  supportsBatchModes: false,         // 单张输入输出,不需要 strategy 选择

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    yield { pct: 0.05, step: '识别图中物体' };

    // 调 LITE 识别多物体
    const { recognizeImageAction } = await import('@/app/actions/recognize');
    const recog = await recognizeImageAction(input.imageData);
    if (!recog.success || !recog.elements || recog.elements.length === 0) {
      yield { pct: 1, step: '失败', error: recog.error || '未识别到物体' };
      return;
    }

    yield { pct: 0.3, step: `识别到 ${recog.elements.length} 个物体,开始抠图布局` };

    // 简化:用 sharp 把识别框区域裁出来,平铺到 4K 白底
    const sharp = (await import('sharp')).default;
    const m = input.imageData.match(/^data:[^;]+;base64,(.+)$/);
    if (!m) {
      yield { pct: 1, step: '失败', error: '图片格式错误' };
      return;
    }
    const buf = Buffer.from(m[1], 'base64');
    const meta = await sharp(buf).metadata();
    const W = meta.width ?? 1024;
    const H = meta.height ?? 1024;

    // 4K 白底
    const canvasSize = 4096;
    let canvas = sharp({
      create: {
        width: canvasSize,
        height: canvasSize,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    }).png();

    // 简单网格布局
    const n = recog.elements.length;
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const cellW = Math.floor(canvasSize / cols);
    const cellH = Math.floor(canvasSize / rows);

    yield { pct: 0.5, step: `${rows}×${cols} 布局合成中` };

    const composites: OverlayOptions[] = [];
    for (let i = 0; i < n; i++) {
      const el = recog.elements[i];
      const bbox = el.bbox; // {x, y, width, height} 0-1
      const px = Math.floor(bbox.x * W);
      const py = Math.floor(bbox.y * H);
      const pw = Math.max(1, Math.floor(bbox.width * W));
      const ph = Math.max(1, Math.floor(bbox.height * H));

      try {
        const piece = await sharp(buf)
          .extract({ left: px, top: py, width: pw, height: ph })
          .resize(cellW - 40, cellH - 40, { fit: 'inside', withoutEnlargement: true })
          .png()
          .toBuffer();
        const r = Math.floor(i / cols);
        const c = i % cols;
        composites.push({
          input: piece,
          left: c * cellW + 20,
          top: r * cellH + 20,
        });
      } catch (e) {
        console.warn('[element-tile] piece extract failed:', e);
      }
    }

    canvas = canvas.composite(composites);
    const out = await canvas.png().toBuffer();
    const outDataUri = `data:image/png;base64,${out.toString('base64')}`;

    yield {
      pct: 1,
      step: '完成',
      artifacts: [outDataUri],
    };
  },
};

registerScript(script);
export default script;
