// ============================================
// i18n 消息字典 — 简单字典式 i18n（不依赖额外库）
// 用法：
//   import { t } from '@/lib/i18n';
//   t('home.hero.tagline')
// ============================================

export type Locale = 'zh-CN' | 'en';

export const DEFAULT_LOCALE: Locale = 'zh-CN';

export const MESSAGES = {
  'zh-CN': {
    'app.name': 'SUPERART',
    'app.tagline': 'AI 超级设计引擎',
    'nav.home': '首页',
    'nav.projects': '项目',
    'nav.settings': '设置',
    'auth.signIn': '登录',
    'auth.signOut': '退出登录',
    'auth.signInGoogle': '使用 Google 登录',
    'auth.gateMessage': '登录以查看你的工作区',

    'home.hero.title': 'SUPERART',
    'home.hero.subtitle': '下一代 AI 语义设计引擎',
    'home.hero.description': '精准标记 · N8N 网状画布 · 生产级 Photoshop 工作台',
    'home.recent': '最近工作区',
    'home.recent.empty': '尚未创建项目',
    'home.feature.graph.title': 'N8N 网状画布',
    'home.feature.graph.desc': '每次生成都成为一个节点，父节点向右挂子节点，创作脉络一目了然',
    'home.feature.mark.title': 'Mark 语义编辑',
    'home.feature.mark.desc': '点击图中任意位置 + 自然语言指令 → AI 精准编辑该区域',
    'home.feature.multi.title': '一键多视角',
    'home.feature.multi.desc': '三视图 / 九视图 360° 一键生成，批量挂载为子节点',

    'projects.title': '所有项目',
    'projects.subtitle.empty': '请先登录查看项目',
    'projects.subtitle.count': '共 {count} 个项目',
    'projects.create': '新建项目',
    'projects.search.placeholder': '搜索项目名称…',
    'projects.empty.title': '还没有任何项目',
    'projects.empty.desc': '点击右上角「新建项目」开始你的第一个创作',
    'projects.empty.search': '没有匹配的项目',
    'projects.empty.searchDesc': '试试其他搜索词',
    'projects.sort.updated': '最近修改',
    'projects.sort.created': '创建时间',
    'projects.sort.title': '名称',
    'projects.delete.confirm': '删除 {n} 个项目？所有画布历史和设置将不可恢复。',

    'canvas.tool.move': '移动 / 选择',
    'canvas.tool.mark': '标记 — 语义编辑',
    'canvas.tool.magic': '魔术棒 — 识别元素',
    'canvas.tool.crop': '裁切 / 画布扩展',
    'canvas.tool.eraser': '智能擦除',
    'canvas.tool.text': '文字',
    'canvas.tool.hand': '抓手 — 平移',
    'canvas.tool.zoom': '缩放',
    'canvas.empty.graph': '网状画布已就绪',
    'canvas.empty.graphDesc': '在底部输入提示词创建首个图节点。',

    'panel.layers': '图层',
    'panel.history': '历史',
    'panel.properties': '属性',
    'panel.generate': '生成',
    'panel.brand': '品牌',
    'panel.version': '版本',

    'common.save': '保存',
    'common.cancel': '取消',
    'common.delete': '删除',
    'common.confirm': '确认',
    'common.loading': '加载中…',
    'common.notSet': '未设置',
  },
  'en': {
    'app.name': 'SUPERART',
    'app.tagline': 'AI Super-Design Engine',
    'nav.home': 'Home',
    'nav.projects': 'Projects',
    'nav.settings': 'Settings',
    'auth.signIn': 'Sign in',
    'auth.signOut': 'Sign out',
    'auth.signInGoogle': 'Sign in with Google',
    'auth.gateMessage': 'Sign in to view your workspace',

    'home.hero.title': 'SUPERART',
    'home.hero.subtitle': 'Next-gen AI semantic design engine',
    'home.hero.description': 'Precise marking · N8N graph canvas · Production-grade Photoshop workspace',
    'home.recent': 'Recent Workspaces',
    'home.recent.empty': 'No projects yet',
    'home.feature.graph.title': 'N8N Graph Canvas',
    'home.feature.graph.desc': 'Every generation becomes a node; parent → child trace your creative lineage at a glance',
    'home.feature.mark.title': 'Semantic Mark Editing',
    'home.feature.mark.desc': 'Click anywhere on the image + natural-language instruction → AI edits exactly that region',
    'home.feature.multi.title': 'One-Click Multi-View',
    'home.feature.multi.desc': '3-view or 9-view 360° rotation, batch-attached as child nodes',

    'projects.title': 'All Projects',
    'projects.subtitle.empty': 'Sign in to view projects',
    'projects.subtitle.count': '{count} projects',
    'projects.create': 'New Project',
    'projects.search.placeholder': 'Search project name…',
    'projects.empty.title': 'No projects yet',
    'projects.empty.desc': 'Click "New Project" in the top right to start',
    'projects.empty.search': 'No matching projects',
    'projects.empty.searchDesc': 'Try a different search',
    'projects.sort.updated': 'Last Modified',
    'projects.sort.created': 'Created',
    'projects.sort.title': 'Title',
    'projects.delete.confirm': 'Delete {n} project(s)? Canvas history and settings will be unrecoverable.',

    'canvas.tool.move': 'Move / Select',
    'canvas.tool.mark': 'Mark — Semantic Edit',
    'canvas.tool.magic': 'Magic Wand — Recognize',
    'canvas.tool.crop': 'Crop / Outpaint',
    'canvas.tool.eraser': 'Smart Eraser',
    'canvas.tool.text': 'Text',
    'canvas.tool.hand': 'Hand — Pan',
    'canvas.tool.zoom': 'Zoom',
    'canvas.empty.graph': 'Graph canvas ready',
    'canvas.empty.graphDesc': 'Enter a prompt below to create the first node.',

    'panel.layers': 'Layers',
    'panel.history': 'History',
    'panel.properties': 'Properties',
    'panel.generate': 'Generate',
    'panel.brand': 'Brand',
    'panel.version': 'Versions',

    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.delete': 'Delete',
    'common.confirm': 'Confirm',
    'common.loading': 'Loading…',
    'common.notSet': 'Not set',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES['zh-CN'];
