// 品类预设 — QuickTags 用
// 6 个品类(从截图里看到的:设计 / 品牌 / 社交媒体 / 海报 / 电商 / Logo)
// 每个品类带尺寸矩阵 + 风格选项 + 默认值。

export type CategoryKey = 'design' | 'brand' | 'social' | 'poster' | 'ecommerce' | 'logo';

export interface SizeOption {
  label: string;            // 显示名,如 "1:1"
  aspectRatio: string;      // "1:1" / "4:3"
  imageSize?: string;       // 可选 imageSize 参数(给 Gemini)
  pixelHint: string;        // "1024×1024" 这种参考标
  platform?: string;        // "微信朋友圈" / "通用"
  w: number;                // 像素宽
  h: number;                // 像素高
}

export interface PromptStyle {
  key: string;
  label: string;            // 按钮文字
  prefix: string;           // 拼到 prompt 前的英文片段
}

export interface CategoryConfig {
  key: CategoryKey;
  label: string;            // 中文按钮文字
  emoji: string;
  description?: string;
  sizes: SizeOption[];
  styles: PromptStyle[];
}

// ─── 通用尺寸合集 ─────────────────────────────────
const COMMON_SIZES: Record<string, SizeOption> = {
  square:    { label: '1:1',  aspectRatio: '1:1',  pixelHint: '1024×1024', w: 1024, h: 1024 },
  classic:   { label: '4:3',  aspectRatio: '4:3',  pixelHint: '1280×960',  w: 1280, h: 960  },
  portrait:  { label: '3:4',  aspectRatio: '3:4',  pixelHint: '960×1280',  w: 960,  h: 1280 },
  wide:      { label: '16:9', aspectRatio: '16:9', pixelHint: '1792×1024', w: 1792, h: 1024 },
  vertical:  { label: '9:16', aspectRatio: '9:16', pixelHint: '1024×1792', w: 1024, h: 1792 },
};

// ─── 通用风格合集 ─────────────────────────────────
const COMMON_STYLES: Record<string, PromptStyle> = {
  minimal:    { key: 'minimal',    label: '极简',     prefix: 'Minimal flat design with clean composition, ample white space, restrained palette' },
  cinematic:  { key: 'cinematic',  label: '电影感',   prefix: 'Cinematic photography with anamorphic lens, teal-and-orange grading, dramatic lighting' },
  japanese:   { key: 'japanese',   label: '日系',     prefix: 'Soft Japanese editorial style, pastel colors, gentle film grain' },
  cyberpunk:  { key: 'cyberpunk',  label: '赛博朋克', prefix: 'Cyberpunk neon aesthetic, magenta-cyan rim lighting, holographic UI elements' },
  vintage:    { key: 'vintage',    label: '复古',     prefix: '1970s vintage poster, halftone dots, warm earth tones, mid-century typography' },
  bold:       { key: 'bold',       label: '强烈',     prefix: 'Bold high-contrast graphic design, saturated colors, dramatic geometric shapes' },
  illustrate: { key: 'illustrate', label: '插画',     prefix: 'Flat vector illustration, geometric shapes, limited palette, editorial illustration look' },
  studio:     { key: 'studio',     label: '工作室',   prefix: 'Professional studio photography, softbox lighting, clean white backdrop, product hero shot' },
  warm:       { key: 'warm',       label: '温暖',     prefix: 'Warm cozy lighting, golden hour, inviting atmosphere, lifestyle scene' },
};

// ─── 品类配置 ────────────────────────────────────
export const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    key: 'design',
    label: '设计',
    emoji: '✨',
    description: '通用设计类目',
    sizes: [COMMON_SIZES.square, COMMON_SIZES.classic, COMMON_SIZES.portrait, COMMON_SIZES.wide, COMMON_SIZES.vertical],
    styles: [COMMON_STYLES.minimal, COMMON_STYLES.bold, COMMON_STYLES.illustrate, COMMON_STYLES.cinematic, COMMON_STYLES.vintage],
  },
  {
    key: 'brand',
    label: '品牌',
    emoji: '👜',
    description: '品牌主视觉 / KV',
    sizes: [
      { ...COMMON_SIZES.square,   platform: '通用 KV' },
      { ...COMMON_SIZES.wide,     platform: 'Banner 横版' },
      { ...COMMON_SIZES.classic,  platform: '横向主图' },
      { ...COMMON_SIZES.portrait, platform: '竖向主图' },
    ],
    styles: [COMMON_STYLES.minimal, COMMON_STYLES.studio, COMMON_STYLES.cinematic, COMMON_STYLES.bold, COMMON_STYLES.warm],
  },
  {
    key: 'social',
    label: '社交媒体',
    emoji: '💬',
    description: '社交平台预设',
    sizes: [
      { label: '微信朋友圈', aspectRatio: '1:1',    pixelHint: '1080×1080', platform: '微信',   w: 1080, h: 1080 },
      { label: '微信公众号', aspectRatio: '2.35:1', pixelHint: '900×383',   platform: '微信',   w: 900,  h: 383  },
      { label: '微博配图',   aspectRatio: '1:1',    pixelHint: '1080×1080', platform: '微博',   w: 1080, h: 1080 },
      { label: '小红书',     aspectRatio: '3:4',    pixelHint: '1242×1660', platform: '小红书', w: 1242, h: 1660 },
      { label: '抖音封面',   aspectRatio: '9:16',   pixelHint: '1080×1920', platform: '抖音',   w: 1080, h: 1920 },
      { label: 'B站封面',    aspectRatio: '16:10',  pixelHint: '1320×825',  platform: 'B站',    w: 1320, h: 825  },
    ],
    styles: [COMMON_STYLES.bold, COMMON_STYLES.illustrate, COMMON_STYLES.warm, COMMON_STYLES.minimal, COMMON_STYLES.cyberpunk],
  },
  {
    key: 'poster',
    label: '海报',
    emoji: '🍔',
    description: '海报 / 宣传物料',
    sizes: [
      { ...COMMON_SIZES.portrait, label: '海报 3:4' },
      { ...COMMON_SIZES.vertical, label: '海报 9:16' },
      { label: 'A4 传单',  aspectRatio: '1:1.41', pixelHint: '2480×3508', platform: 'A4',  w: 2480, h: 3508 },
      { label: '易拉宝',   aspectRatio: '1:3',    pixelHint: '800×2400',  platform: '展架', w: 800,  h: 2400 },
    ],
    styles: [COMMON_STYLES.bold, COMMON_STYLES.cinematic, COMMON_STYLES.vintage, COMMON_STYLES.illustrate, COMMON_STYLES.minimal],
  },
  {
    key: 'ecommerce',
    label: '电商',
    emoji: '🛒',
    description: '电商详情图 / 主图',
    sizes: [
      { label: '天猫主图', aspectRatio: '1:1', pixelHint: '800×800',   platform: '天猫', w: 800,  h: 800  },
      { label: '淘宝详情', aspectRatio: '1:2', pixelHint: '750×1500',  platform: '淘宝', w: 750,  h: 1500 },
      { label: '京东首焦', aspectRatio: '16:5', pixelHint: '1920×600', platform: '京东', w: 1920, h: 600  },
      { ...COMMON_SIZES.square,  platform: '通用 1:1' },
    ],
    styles: [COMMON_STYLES.studio, COMMON_STYLES.bold, COMMON_STYLES.warm, COMMON_STYLES.minimal],
  },
  {
    key: 'logo',
    label: 'Logo',
    emoji: '🅾️',
    description: '品牌标志 / 图形 logo',
    sizes: [
      { ...COMMON_SIZES.square, platform: '正方 Logo' },
      { label: '横版 Logo', aspectRatio: '4:1', pixelHint: '1024×256', platform: '横向使用', w: 1024, h: 256 },
      { label: '徽章 Logo', aspectRatio: '1:1', pixelHint: '512×512',  platform: '徽章', w: 512, h: 512 },
    ],
    styles: [COMMON_STYLES.minimal, COMMON_STYLES.bold, COMMON_STYLES.vintage, COMMON_STYLES.illustrate],
  },
];

// ─── 工具函数 ────────────────────────────────────

export function getCategoryByLabel(label: string): CategoryConfig | undefined {
  return CATEGORY_CONFIGS.find(c => c.label === label);
}

export function getCategoryByKey(key: CategoryKey | string): CategoryConfig | undefined {
  return CATEGORY_CONFIGS.find(c => c.key === key);
}

export function getDefaultSize(key: CategoryKey | string): SizeOption {
  const cat = getCategoryByKey(key);
  if (cat && cat.sizes.length > 0) return cat.sizes[0];
  return COMMON_SIZES.square;
}

export function getDefaultStyle(key: CategoryKey | string): PromptStyle {
  const cat = getCategoryByKey(key);
  if (cat && cat.styles.length > 0) return cat.styles[0];
  return COMMON_STYLES.minimal;
}
