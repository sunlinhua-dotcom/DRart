// ============================================
// brand-pack.ts (M4.4) — 品牌物料包(M4 核心卖点)
// 输入 Logo + 一张产品图 + 标语 → 完整 VI:
//   - Logo 4 变体(grid 2×2)
//   - 主视觉海报 ×3(grid 3×1)
//   - 商品多视角 ×6(grid 3×2)
//   - 社媒九宫格(grid 3×3)
//   - 名片 + 信纸(grid 2×1)
// 共 6 次 API 调用 → 25 件物料
// ============================================

import 'server-only';
import { registerScript, type SmartScript, type ScriptProgress } from './index';
import { splitGridImage } from '@/lib/grid-split-server';

interface BrandPackInput {
  logo: string;          // base64 or /api/images URL
  productImage: string;
  slogan: string;
  brandTone?: string;
}

const script: SmartScript<BrandPackInput> = {
  id: 'brand-pack',
  name: '品牌物料包',
  category: 'brand',
  description: '上传 Logo + 产品图 + 标语 → 一键生成 25 件 VI 物料(Logo 变体/海报/视角/九宫格/名片信纸)。6 次 API 调用',
  inputSpec: {
    fields: [
      { name: 'logo',         label: 'Logo',     type: 'image', required: true },
      { name: 'productImage', label: '产品主图', type: 'image', required: true },
      { name: 'slogan',       label: '品牌标语', type: 'text',  required: true },
      { name: 'brandTone',    label: '品牌调性(可空,如 "专业 / 现代 / 暖色")', type: 'text' },
    ],
  },
  estimatedCredits: () => 6 * 0.06,    // 6 次 grid 调用

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    const tone = input.brandTone || '专业、现代';
    const refs = [input.logo, input.productImage];
    const { generateImageAction } = await import('@/app/actions/generate');
    const artifacts: string[] = [];

    // 1. Logo 4 变体
    yield { pct: 0.05, step: '1/6 Logo 4 变体' };
    {
      const prompt = [
        'Generate ONE 2×2 grid showing 4 logo applications, no borders.',
        'cell (1,1): logo on light bg #F5F5F5',
        'cell (1,2): logo on dark bg #1A1A1A',
        'cell (2,1): reverse white version',
        'cell (2,2): single-color black version',
        'Preserve logo proportions across all cells.',
      ].join('\n');
      const r = await generateImageAction({ prompt, referenceImages: [input.logo], aspectRatio: '1:1', imageSize: '4K' });
      if (r.success && r.imageData) {
        const slices = await splitGridImage(r.imageData, 2, 2, 4);
        artifacts.push(...slices);
      }
    }

    // 2. 主视觉海报 3 张(横/竖/方)
    yield { pct: 0.2, step: '2/6 主视觉海报' };
    {
      const prompt = [
        `Generate ONE 3×1 grid (3 cells horizontally), no borders.`,
        `Each cell is a hero poster featuring the product, slogan: "${input.slogan}"`,
        `Brand tone: ${tone}`,
        'cell 1: landscape 16:9 hero poster',
        'cell 2: portrait 9:16 hero poster',
        'cell 3: square 1:1 hero poster',
      ].join('\n');
      const r = await generateImageAction({ prompt, referenceImages: refs, aspectRatio: '16:9', imageSize: '4K' });
      if (r.success && r.imageData) {
        const slices = await splitGridImage(r.imageData, 1, 3, 3);
        artifacts.push(...slices);
      }
    }

    // 3. 商品多视角 6 张
    yield { pct: 0.4, step: '3/6 商品 6 视角' };
    {
      const { multiViewAction } = await import('@/app/actions/multi-view');
      const r = await multiViewAction({
        imageData: input.productImage,
        count: 6,
        batchMode: 'grid',
      });
      if (r.success) artifacts.push(...r.views.filter(v => v.imageData).map(v => v.imageData!));
    }

    // 4. 社媒九宫格
    yield { pct: 0.6, step: '4/6 社媒九宫格' };
    {
      const prompt = [
        'Generate ONE 3×3 grid for Instagram profile, no borders.',
        'All 9 cells share the same brand visual style — when stacked as 3×3 they form a cohesive aesthetic.',
        `Brand tone: ${tone}. Slogan accent: "${input.slogan}"`,
        'Mix product close-ups, lifestyle shots, and abstract brand patterns.',
      ].join('\n');
      const r = await generateImageAction({ prompt, referenceImages: refs, aspectRatio: '1:1', imageSize: '4K' });
      if (r.success && r.imageData) {
        const slices = await splitGridImage(r.imageData, 3, 3, 9);
        artifacts.push(...slices);
      }
    }

    // 5. 名片 + 信纸
    yield { pct: 0.85, step: '5/6 名片 + 信纸' };
    {
      const prompt = [
        'Generate ONE 2×1 grid (2 cells horizontally), no borders.',
        'cell 1: a clean business card design with the brand logo and slogan, A6 horizontal layout',
        'cell 2: a clean letterhead with the brand logo top-left corner, A4 portrait layout',
        `Brand tone: ${tone}`,
      ].join('\n');
      const r = await generateImageAction({ prompt, referenceImages: [input.logo], aspectRatio: '16:9', imageSize: '4K' });
      if (r.success && r.imageData) {
        const slices = await splitGridImage(r.imageData, 1, 2, 2);
        artifacts.push(...slices);
      }
    }

    yield { pct: 1, step: `完成,共 ${artifacts.length} 件物料`, artifacts };
  },
};

registerScript(script);
export default script;
