// ============================================
// social-9grid.ts (M4.5) — 社媒九宫格
// 主题图 + 9 条文案 → 9 张 1:1 图,拼起来视觉连贯
// 网格模式 3×3 1× API
// ============================================

import 'server-only';
import { registerScript, type SmartScript, type ScriptProgress } from './index';
import { buildGridLayout } from '@/lib/batch-strategy';
import { splitGridImage } from '@/lib/grid-split-server';

interface SocialInput {
  imageData: string;     // 主视觉参考图
  captions: string[];    // 9 条文案
}

const script: SmartScript<SocialInput> = {
  id: 'social-9grid',
  name: '社媒九宫格',
  category: 'social',
  description: '基于主视觉 + 9 条文案,生成 IG 主页视觉连贯的九张方图',
  inputSpec: {
    fields: [
      { name: 'imageData', label: '主视觉参考', type: 'image', required: true },
      { name: 'captions', label: '9 条文案(用换行分隔)', type: 'text', required: true },
    ],
  },
  estimatedCredits: () => 0.06,

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    const captions = (input.captions || []).slice(0, 9);
    if (captions.length < 9) {
      yield { pct: 1, step: '失败', error: '需要 9 条文案' };
      return;
    }

    yield { pct: 0.1, step: '准备 3×3 grid prompt' };

    const layout = buildGridLayout(9);

    const cellLines = captions.map((cap, i) => {
      const r = Math.floor(i / 3) + 1;
      const c = (i % 3) + 1;
      return `cell (${r},${c}): "${cap.trim()}" — keep visual continuity with adjacent cells`;
    });
    const prompt = [
      'Generate ONE 3×3 grid image, no borders, no gutters.',
      'All 9 cells share the same visual style, color palette, and aesthetic — when viewed together as a 3×3 grid, the cells form a cohesive Instagram profile look.',
      'Each cell illustrates the caption below.',
      '',
      ...cellLines,
      '',
      'Output a single 3×3 grid, total ~4096×4096 px, no text overlays unless caption explicitly requires it.',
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

    yield { pct: 0.7, step: '切片 9 张' };

    const slices = await splitGridImage(gen.imageData, layout.rows, layout.cols, 9);
    yield {
      pct: 1,
      step: '完成',
      artifacts: slices,
    };
  },
};

registerScript(script);
export default script;
