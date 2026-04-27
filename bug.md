# LOVARTFAKE Bug 登记册

> 所有遇到的 bug 都进这个文件。每条 bug 一个章节。
> 状态:🔴 未修 / 🟡 修了未验证 / 🟢 已修+已验证

---

## 模板

```
### BUG-NNNN · [简短标题]

- **状态**: 🔴 未修
- **发现时间**: YYYY-MM-DD HH:MM
- **位置**: 文件路径 / 页面 / 组件
- **现象**: 用户做了什么,看到了什么
- **错误信息**:
    ```
    报错堆栈
    ```
- **根因分析**: 为什么坏的
- **修复方案**: 怎么修
- **验证方法**: 截图 / 命令 / 测试
- **修复 commit / 时间**:
- **验证结果**:
```

---

## 历史 Bug(从原始 21 条提示词里提取出来的)

### BUG-0001 · 未登录用户在「最近工作」看到项目

- **状态**: 🟡 修了未验证(原会话改过,但搬硬盘后未再次验证)
- **发现时间**: 2026-04-24 23:10
- **位置**: 首页 + `app/actions/db-actions.ts` 里的项目查询
- **现象**: 没登录也能看到「最近工作」列表里的项目
- **根因分析**: 项目查询没按 `session.user.id` 过滤
- **修复方案**: 在 `getRecentProjects()` 里强制 require session,无 session 返回 `[]`
- **验证方法**: 截图未登录首页 → 应只看到 hero,不看到项目列表

---

### BUG-0002 · RemoveBG Base64 decoding failed

- **状态**: 🟡 修了未验证(`lib/resolve-image.ts` 已实现)
- **发现时间**: 2026-04-25 10:25
- **位置**: `components/SmartCanvas.tsx:996` `handleRemoveBackground`
- **现象**: 点魔术棒/去背 → API 400 错误
- **错误信息**:
    ```
    API 请求失败 (400): Invalid value at 'contents[0].parts[0].inline_data.data' (TYPE_BYTES),
    Base64 decoding failed for "/api/images/***.jpg"
    ```
- **根因分析**: server action 直接把 `/api/images/foo.jpg` 这种 URL 当成 base64 数据传给 Gemini
- **修复方案**: 在所有 server action 入口先调 `await resolveImageData(input)`,把 URL 读盘转 base64 data URI
- **验证方法**: 上传一张图 → 点去背 → 应能返回去背后的图

---

### BUG-0003 · 三视图输出不像三视图

- **状态**: 🟡 修了未验证
- **发现时间**: 2026-04-25 10:38
- **位置**: `app/actions/multi-view.ts`
- **现象**: 用户「你管这个叫三视图?」—— 输出的图片不是三个视角,而是变成商品摄影 / 单物白底等
- **根因分析**: 旧 prompt 用「这个物体」「纯白背景」太模糊,模型自由发挥
- **修复方案**: 加 `SCENE_PRESERVE` 强约束 prompt,明确要求保留所有主体/道具/光照,只改相机角度
- **验证方法**: 给一张多元素图(如锅里宫保鸡丁) → 三视图 → 应输出同一场景的正/侧/背三个视角,所有元素都还在

---

### BUG-0004 · LayerTree 大段功能缺失(stub 收尾)

- **状态**: 🔴 未修(显式 stub)
- **发现时间**: 2026-04-25 22:00(恢复时发现)
- **位置**: `components/LayerTree.tsx` 第 306 行后
- **现象**: 图层面板只显示 Mark Pin 列表,缺:
  - 「画布背景」图层显示和锁定
  - Overlay(Logo / Sticker)拖拽列表
  - 文字层(OCR 分离出的文字)列表
  - AI 工具组(场景 / 风格 / 扩展 / 擦除)按钮
- **根因分析**: 原文件 ~1046 行,JSONL 历史只覆盖到第 306 行,后面约 700 行丢失
- **修复方案**: 基于 `AUDIT_AND_PLAN.md` 描述 + Mark Pin 已恢复的样式,**重写整个底部 JSX**
- **验证方法**: 截图项目页右侧「图层」tab,应显示完整四组(Mark / 背景+元素 / Overlay / Text)+ AI 工具组

---

### BUG-0005 · VersionControl 仅剩 stub

- **状态**: 🔴 未修(显式 stub)
- **发现时间**: 2026-04-25 22:00
- **位置**: `components/VersionControl.tsx`
- **现象**: 快照功能可显示 + 新建,但 `getProjectSnapshots/createSnapshot/deleteSnapshot` 是空 stub,实际不读写数据库
- **修复方案**: 接回 `app/actions/db-actions.ts` 里真实实现(如果存在)或新写
- **验证方法**: 创建一个快照 → 刷新页面 → 应能看到刚创建的快照

---
