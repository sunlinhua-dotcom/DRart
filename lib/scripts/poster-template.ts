// ============================================
// poster-template.ts (M4.5) — 文字海报模板
// 输入主题 + 文案 → 9:16 海报(背景图 + TextOverlay 占位)
// ============================================

import 'server-only';
import { registerScript, type SmartScript, type ScriptProgress } from './index';

const TEMPLATE_PROMPTS: Record<string, string> = {
  '春节': '中国春节红金主色调,腊梅枝、元宝、灯笼装饰,9:16 竖版海报背景,留出顶部 30% 空间给标题文字',
  '中秋': '深蓝渐变夜空,圆月 + 桂花,中式古风,9:16 竖版海报背景',
  '双11': '红色脉冲光效,折扣气氛,大气电商风,9:16 竖版海报背景',
  '招聘': '清新简洁科技蓝,几何形状,扁平风格,9:16 竖版海报背景',
  '新品发布': '渐变玫瑰金,光晕效果,产品高级感,9:16 竖版海报背景',
};

interface PosterInput {
  template: keyof typeof TEMPLATE_PROMPTS;
  title: string;
  subtitle?: string;
}

const script: SmartScript<PosterInput> = {
  id: 'poster-template',
  name: '文字海报模板',
  category: 'social',
  description: '选模板 + 填字 → 30s 出 9:16 海报背景(文字层用 TextOverlay 后续可编辑)',
  inputSpec: {
    fields: [
      {
        name: 'template', label: '主题模板',
        type: 'select', required: true, default: '新品发布',
        options: Object.keys(TEMPLATE_PROMPTS).map(k => ({ value: k, label: k })),
      },
      { name: 'title', label: '主标题', type: 'text', required: true },
      { name: 'subtitle', label: '副标题', type: 'text' },
    ],
  },
  estimatedCredits: () => 0.04,

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    const tmpl = TEMPLATE_PROMPTS[input.template];
    if (!tmpl) {
      yield { pct: 1, step: '失败', error: '未知模板' };
      return;
    }
    yield { pct: 0.1, step: `生成 ${input.template} 海报背景` };

    const prompt = [
      tmpl,
      '',
      'IMPORTANT: Do NOT render any text/letters in the image. Leave clean space for text overlay.',
      `Title placeholder area should accommodate: "${input.title}"`,
      input.subtitle ? `Subtitle placeholder: "${input.subtitle}"` : '',
    ].filter(Boolean).join('\n');

    const { generateImageAction } = await import('@/app/actions/generate');
    const gen = await generateImageAction({
      prompt,
      aspectRatio: '9:16',
      imageSize: '2K',
    });

    if (!gen.success || !gen.imageData) {
      yield { pct: 1, step: '失败', error: gen.error };
      return;
    }

    yield {
      pct: 1,
      step: '完成,文字层在前端 TextOverlay 渲染',
      artifacts: [gen.imageData],
    };
  },
};

registerScript(script);
export default script;
