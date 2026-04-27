// ============================================
// logo-variants.ts (M4.5) — Logo 变体
// 输入 Logo → 4 张应用变体(浅底/深底/反白/单色)
// 网格 2×2 1× API
// ============================================

import 'server-only';
import { registerScript, type SmartScript, type ScriptProgress } from './index';
import { splitGridImage } from '@/lib/grid-split-server';

interface LogoVariantsInput {
  imageData: string;
}

const VARIANTS = [
  '原版 Logo on light background (#F5F5F5),展示 Logo 在浅底场景中的应用效果',
  '原版 Logo on dark background (#1A1A1A),展示 Logo 在深底场景中的应用效果',
  '反白单色版本(只保留主形状,白色填充,黑色描边)',
  '单色黑(全部转换为纯黑无渐变,适合传真和印章)',
];

const script: SmartScript<LogoVariantsInput> = {
  id: 'logo-variants',
  name: 'Logo 变体出图',
  category: 'brand',
  description: '从原 Logo 一键生成 4 种应用变体(浅底 / 深底 / 反白 / 单色)',
  inputSpec: {
    fields: [
      { name: 'imageData', label: 'Logo 原图', type: 'image', required: true },
    ],
  },
  estimatedCredits: () => 0.06,

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    yield { pct: 0.1, step: '生成 2×2 网格图' };

    const prompt = [
      'Generate ONE 2×2 grid image showing 4 application variants of the input logo, each cell ~2048×2048.',
      'No borders, no gutters between cells.',
      '',
      `cell (1,1): ${VARIANTS[0]}`,
      `cell (1,2): ${VARIANTS[1]}`,
      `cell (2,1): ${VARIANTS[2]}`,
      `cell (2,2): ${VARIANTS[3]}`,
      '',
      'Each cell must contain the SAME logo shape (preserve proportions); only the color/background changes.',
    ].join('\n');

    const { generateImageAction } = await import('@/app/actions/generate');
    const gen = await generateImageAction({
      prompt,
      referenceImages: [input.imageData],
      aspectRatio: '1:1',
      imageSize: '4K',
    });

    if (!gen.success || !gen.imageData) {
      yield { pct: 1, step: '失败', error: gen.error };
      return;
    }

    const slices = await splitGridImage(gen.imageData, 2, 2, 4);
    yield {
      pct: 1,
      step: '完成 4 张变体',
      artifacts: slices,
    };
  },
};

registerScript(script);
export default script;
