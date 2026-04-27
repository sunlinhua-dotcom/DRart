// ============================================
// scripts/index.ts (M4.1) — 智能脚本注册中心
// 任何"批量/产线"功能都注册到此,共享成本预估 + 进度反馈协议
// ============================================

import 'server-only';

export type ScriptCategory = 'multi-view' | 'product' | 'social' | 'brand' | 'utility';

export interface ScriptInputField {
  name: string;
  label: string;
  type: 'text' | 'image' | 'number' | 'select';
  required?: boolean;
  default?: string | number;
  options?: Array<{ value: string; label: string }>;
  helpText?: string;
}

export interface ScriptInputSpec {
  fields: ScriptInputField[];
}

export interface ScriptProgress {
  /** 0 ~ 1 */
  pct: number;
  /** 当前步骤名 */
  step: string;
  /** 已产出物(累计) */
  artifacts?: string[];
  /** 错误(若有) */
  error?: string;
}

export interface ScriptContext {
  userId: string;
  projectId: number;
  /** 取消 token,用户中途点取消时 abort.signal.aborted = true */
  abort: AbortController;
}

export interface SmartScript<I = Record<string, unknown>> {
  id: string;
  name: string;
  category: ScriptCategory;
  description: string;
  inputSpec: ScriptInputSpec;
  /** 估算 credits(根据输入返回数字) */
  estimatedCredits: (input: I) => number;
  /** 是否走 BatchStrategySelector(M3.2)前置弹层 */
  supportsBatchModes?: boolean;
  /**
   * 执行脚本 — 流式生成器,每 yield 一次 progress
   * 错误用 yield { error } + return 表达
   */
  run(input: I, ctx: ScriptContext): AsyncGenerator<ScriptProgress, void, unknown>;
}

// ─── 注册中心 ───────────────────────────────────

// 用 unknown 通用宽松类型,各脚本传入自己的具体 input 类型;调用方按 id 自行 narrow
type AnyScript = SmartScript<never> | SmartScript<Record<string, unknown>>;

const REGISTRY = new Map<string, AnyScript>();

export function registerScript<I>(s: SmartScript<I>): void {
  REGISTRY.set(s.id, s as unknown as AnyScript);
}

export function getScript(id: string): AnyScript | undefined {
  return REGISTRY.get(id);
}

export function listScripts(category?: ScriptCategory): AnyScript[] {
  const all = Array.from(REGISTRY.values());
  return category ? all.filter(s => s.category === category) : all;
}

// 触发懒注册(import 副作用)
import './element-tile';
import './camera-rig';
import './social-9grid';
import './logo-variants';
import './poster-template';
import './brand-pack';
