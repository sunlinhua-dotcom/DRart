// ⚠️ STUB — 此文件原版在恢复时丢失。
// 提供 BatchWorkstation / settings 用到的最小预设；用户可基于此扩展。

/* eslint-disable @typescript-eslint/no-explicit-any */

export type SizePreset = {
  name: string;
  platform: string;
  ratio: string;
  category: 'social' | 'ecommerce' | 'print';
  w?: number;
  h?: number;
};

// 关键预设：界面里「批量延展」的勾选项就是从这里渲染。
export const PLATFORM_PRESETS: SizePreset[] = [
  { name: '微信朋友圈',   platform: '微信',       ratio: '1:1',    category: 'social',     w: 1080, h: 1080 },
  { name: '微信公众号封面', platform: '微信',       ratio: '2.35:1', category: 'social',     w: 900,  h: 383  },
  { name: '微博配图',     platform: '微博',       ratio: '1:1',    category: 'social',     w: 1080, h: 1080 },
  { name: '小红书封面',   platform: '小红书',     ratio: '3:4',    category: 'social',     w: 1242, h: 1660 },
  { name: '抖音封面',     platform: '抖音',       ratio: '9:16',   category: 'social',     w: 1080, h: 1920 },
  { name: 'B站封面',      platform: 'B站',        ratio: '16:10',  category: 'social',     w: 1320, h: 825  },
  { name: '天猫主图',     platform: '天猫',       ratio: '1:1',    category: 'ecommerce',  w: 800,  h: 800  },
  { name: '淘宝详情页',   platform: '淘宝',       ratio: '1:2',    category: 'ecommerce',  w: 750,  h: 1500 },
  { name: '京东首焦',     platform: '京东',       ratio: '16:5',   category: 'ecommerce',  w: 1920, h: 600  },
  { name: 'A4 传单',      platform: 'A4',         ratio: '1:1.41', category: 'print',      w: 2480, h: 3508 },
  { name: '易拉宝',       platform: '展架',       ratio: '1:3',    category: 'print',      w: 800,  h: 2400 },
  { name: '户外大牌',     platform: '户外',       ratio: '2:1',    category: 'print',      w: 4096, h: 2048 },
];

// settings 页用到（成本矩阵）。空数组保证不崩。
export const OPERATION_COST_MATRIX: any[] = [];

// USD → CNY 兑换基础值（settings 页显示用）
export const USD_TO_CNY = 7.2;
