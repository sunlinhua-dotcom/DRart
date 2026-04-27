'use client';

// ============================================
// MarkActionsContext (P1-17)
// 把 SmartCanvas 注册的画布操作回调从 zustand store 移出
// 原因：函数引用不应放在 store（破坏 devtools 序列化、违反 single-source-of-truth）
//
// 用法：
//   - 组件内：const actions = useMarkActions()
//   - 命令式（如菜单条 onClick）：getMarkActions()
//   - SmartCanvas 内挂载：setMarkActions(stable)
// ============================================

import { createContext, useContext, useMemo, useState, useCallback, type ReactNode } from 'react';

export interface MarkActionsValue {
  submit?: () => void;
  updateInstruction?: (pinId: string, instruction: string) => void;
  removePin?: (pinId: string) => void;
  clearPins?: () => void;
  toggleSAM?: (pinId: string) => void;
  uploadImage?: (pinId: string) => void;
  removeImage?: (pinId: string) => void;
  mergeAndGenerate?: () => void;
  textSeparate?: () => void;
  removeBackground?: () => void;
  replaceBackground?: (scenePrompt: string) => void;
  outpaint?: (direction: string, aspectRatio?: string) => void;
  eraseObject?: (erasePrompt: string) => void;
  applyStyle?: (stylePrompt: string) => void;
}

const MarkActionsContext = createContext<MarkActionsValue>({});
const MarkActionsSetterContext = createContext<(actions: MarkActionsValue) => void>(() => {});

// 模块级镜像，给命令式调用用（菜单/Properties 面板 onClick 直接 getMarkActions().X?.()）
let _markActionsRef: MarkActionsValue = {};

export function getMarkActions(): MarkActionsValue {
  return _markActionsRef;
}

export function MarkActionsProvider({ children }: { children: ReactNode }) {
  const [actions, setActionsState] = useState<MarkActionsValue>({});

  const setActions = useCallback((next: MarkActionsValue) => {
    _markActionsRef = next;
    setActionsState(next);
  }, []);

  // value 只在 actions 变化时新建（即 SmartCanvas 挂载/卸载这两次），消费者不会被无关 setState 重渲
  const value = useMemo(() => actions, [actions]);

  return (
    <MarkActionsSetterContext.Provider value={setActions}>
      <MarkActionsContext.Provider value={value}>
        {children}
      </MarkActionsContext.Provider>
    </MarkActionsSetterContext.Provider>
  );
}

export function useMarkActions(): MarkActionsValue {
  return useContext(MarkActionsContext);
}

export function useSetMarkActions(): (actions: MarkActionsValue) => void {
  return useContext(MarkActionsSetterContext);
}
