// LOVARTFAKE 风格 / 场景 / 扩展方向预设
// 给 LayerTree 的 AI 工具组用,每条预设带一段会拼到 Gemini prompt 里的中英双语描述。
// 设计参考:Photoshop 风格滤镜 / Lovart 场景模板。

export interface StylePreset {
  id: string;
  label: string;          // 中文按钮文字
  emoji: string;          // 按钮图标
  prefix: string;         // 拼到 prompt 前的英文 / 中文风格描述
  description?: string;   // hover 提示
}

export interface ScenePreset {
  id: string;
  label: string;
  emoji: string;
  prefix: string;
  description?: string;
}

export interface OutpaintDirection {
  id: 'left' | 'right' | 'top' | 'bottom' | 'all';
  label: string;
  icon: string;          // 单字符 emoji 或 ASCII
  defaultRatio: number;  // 0-1
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'commercial-photo',
    label: '商业摄影',
    emoji: '📸',
    prefix: 'High-end commercial photography style with studio lighting, sharp focus, clean composition, and professional color grading',
    description: '工作室硬光 / 锐利对焦 / 商业感配色',
  },
  {
    id: 'cinematic',
    label: '电影感',
    emoji: '🎬',
    prefix: 'Cinematic style with anamorphic lens look, teal-and-orange color grading, shallow depth of field, dramatic side lighting, and 2.35:1 framing',
    description: '宽幅电影色调 / 戏剧光 / 浅景深',
  },
  {
    id: 'japanese-magazine',
    label: '日系杂志',
    emoji: '🌸',
    prefix: 'Japanese magazine editorial style with soft natural light, pastel colors, slightly washed-out highlights, gentle film grain, minimal composition',
    description: '柔光 / 淡雅色 / 极简构图',
  },
  {
    id: 'film-grain',
    label: '胶片质感',
    emoji: '🎞️',
    prefix: 'Analog film photography aesthetic with visible grain, slight color shift in shadows and highlights, soft contrast, 35mm Kodak Portra look',
    description: '颗粒感 / 阴影偏移 / Portra 色',
  },
  {
    id: 'flat-illustration',
    label: '扁平插画',
    emoji: '🎨',
    prefix: 'Flat vector illustration style with bold geometric shapes, limited palette, no gradients, thick clean outlines, modern editorial illustration aesthetic',
    description: '几何 / 限定色板 / 编辑插画',
  },
  {
    id: '3d-clay',
    label: '3D 黏土',
    emoji: '🧱',
    prefix: '3D clay render style with soft shadows, matte clay material, pastel colors, isometric perspective, Pixar-like cute characters',
    description: '黏土材质 / 柔阴影 / 等距',
  },
  {
    id: 'cyberpunk-neon',
    label: '赛博朋克',
    emoji: '🌃',
    prefix: 'Cyberpunk neon aesthetic with magenta-cyan rim lighting, rainy reflective streets, holographic signage, dystopian Tokyo atmosphere',
    description: '霓虹 / 雨夜反光 / 全息',
  },
  {
    id: 'vintage-poster',
    label: '复古海报',
    emoji: '🏛️',
    prefix: '1960s vintage poster art style with halftone dots, warm earth tones, bold sans-serif typography, slight paper texture, mid-century modern composition',
    description: '半调网点 / 大地色 / 现代中世纪',
  },
];

export const SCENE_PRESETS: ScenePreset[] = [
  {
    id: 'studio-white',
    label: '摄影棚白底',
    emoji: '⚪',
    prefix: 'Clean professional studio backdrop, pure white seamless paper, soft diffused lighting from above, no shadows on background',
    description: '产品图标准白底',
  },
  {
    id: 'studio-gradient',
    label: '渐变背景',
    emoji: '🌈',
    prefix: 'Smooth gradient backdrop transitioning from soft warm tone at the top to cooler tone at the bottom, studio softbox lighting',
    description: '上下渐变,商业摄影常用',
  },
  {
    id: 'cafe-window',
    label: '咖啡馆窗边',
    emoji: '☕',
    prefix: 'Cozy cafe scene by a window, warm afternoon sunlight streaming through, wooden table, blurred background of plants and bookshelves',
    description: '暖光 / 木桌 / 虚化前景',
  },
  {
    id: 'kitchen-marble',
    label: '厨房大理石',
    emoji: '🍳',
    prefix: 'Luxury marble kitchen counter, soft natural daylight from a side window, blurred kitchenware in background, food photography composition',
    description: '大理石 / 厨房氛围',
  },
  {
    id: 'outdoor-park',
    label: '户外公园',
    emoji: '🌳',
    prefix: 'Outdoor park scene with green grass, trees in soft bokeh, golden hour sunlight, summer day mood',
    description: '草地 / 黄金时刻',
  },
  {
    id: 'minimal-paper',
    label: '极简纸面',
    emoji: '📄',
    prefix: 'Minimal flat lay on textured craft paper, top-down view, soft directional shadow, neutral palette',
    description: '极简平铺 / 工艺纸',
  },
  {
    id: 'gallery-wall',
    label: '画廊墙',
    emoji: '🖼️',
    prefix: 'Modern art gallery interior, polished concrete floor, white walls with subtle texture, museum-quality spotlight',
    description: '画廊空间 / 聚光',
  },
  {
    id: 'beach-sunset',
    label: '海边日落',
    emoji: '🌅',
    prefix: 'Beach scene at golden hour sunset, soft warm light, gentle waves in the background, ocean breeze atmosphere',
    description: '日落 / 海浪',
  },
];

export const OUTPAINT_DIRECTIONS: OutpaintDirection[] = [
  { id: 'left',   label: '向左扩展',  icon: '⬅️', defaultRatio: 0.3 },
  { id: 'right',  label: '向右扩展',  icon: '➡️', defaultRatio: 0.3 },
  { id: 'top',    label: '向上扩展',  icon: '⬆️', defaultRatio: 0.3 },
  { id: 'bottom', label: '向下扩展',  icon: '⬇️', defaultRatio: 0.3 },
  { id: 'all',    label: '四周扩展',  icon: '🔲', defaultRatio: 0.25 },
];
