// ============================================
// camera-rig.ts (M4.5) — 电商 Camera Rig 多视角
// 使用预设角度集(电商主图 6 视 / Polaroid 4 视 / 360 转盘 12 视)
// 走 grid 模式,1× API 出 N 张同尺寸同风格视角图
// ============================================

import 'server-only';
import { registerScript, type SmartScript, type ScriptProgress } from './index';

const RIG_PRESETS: Record<string, string[]> = {
  'ecom-6': ['正面 0°', '右前 45°', '右侧 90°', '俯视', '后侧 135°', '仰视'],
  'polaroid-4': ['正面', '左斜', '右斜', '俯视'],
  'turntable-12': ['0°', '30°', '60°', '90°', '120°', '150°', '180°', '210°', '240°', '270°', '300°', '330°'],
};

interface CameraRigInput {
  imageData: string;
  preset: keyof typeof RIG_PRESETS;
}

const script: SmartScript<CameraRigInput> = {
  id: 'camera-rig',
  name: 'Camera Rig 多视角',
  category: 'product',
  description: '从一张主图出多视角(电商主图 6 视 / Polaroid 4 视 / 360 转盘 12 视),网格模式 1× 调用',
  inputSpec: {
    fields: [
      { name: 'imageData', label: '主图', type: 'image', required: true },
      {
        name: 'preset', label: '预设',
        type: 'select', required: true, default: 'ecom-6',
        options: [
          { value: 'ecom-6', label: '电商主图 6 视' },
          { value: 'polaroid-4', label: 'Polaroid 4 视' },
          { value: 'turntable-12', label: '360 转盘 12 视' },
        ],
      },
    ],
  },
  estimatedCredits: () => 0.06,    // grid 模式 1× 调用

  async *run(input, _ctx): AsyncGenerator<ScriptProgress, void, unknown> {
    const angles = RIG_PRESETS[input.preset] ?? RIG_PRESETS['ecom-6'];
    yield { pct: 0.1, step: `预设 ${input.preset}: ${angles.length} 视角` };

    const { multiViewAction } = await import('@/app/actions/multi-view');
    const result = await multiViewAction({
      imageData: input.imageData,
      count: angles.length,
      angles,
      batchMode: 'grid',
    });

    if (!result.success) {
      yield { pct: 1, step: '失败', error: result.error };
      return;
    }

    yield {
      pct: 1,
      step: `完成 ${result.views.filter(v => v.imageData).length}/${angles.length}`,
      artifacts: result.views.filter(v => v.imageData).map(v => v.imageData!),
    };
  },
};

registerScript(script);
export default script;
