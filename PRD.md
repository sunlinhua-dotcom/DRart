# LOVARTFAKE / SUPERART — 恢复 + 重建 PRD

> 版本:v1.0 · 2026-04-25 23:55
> 范围:把因移动硬盘事故丢失的功能全部恢复 + 完成原始 21 条提示词的所有需求 + 通过截图验证
> 验证基线:`npm run dev` 在 `~/Desktop/LOVARTFAKE` 运行,Chrome 打开 http://localhost:4603 截图

---

## 0. 验证规则(必须遵守)

1. **每个任务都有完成判定标准**(下文每个任务的「✅ 完成判定」)
2. **没通过判定不准进入下一个任务**,反复修直到通过
3. **每个任务通过都要有截图证据**,存到 `verifications/T<编号>-<时间戳>.png`
4. **每完成一个任务**:更新 `progress.md` 一条条目,同时把 `bug.md` 里相关 bug 状态从 🔴 改为 🟢
5. 遇到新 bug:立刻进 `bug.md`,挂到当前任务下做完再走

---

## 1. 任务总览

总共 **6 个 phase / 35 个任务**,目标是今晚跑完。

| Phase | 标题 | 任务数 | 预计耗时 |
|---|---|---|---|
| P0 | 环境就绪 + API key 配置 | 4 | 10 分钟(含等用户填 key) |
| P1 | dev/build 健康度 | 4 | 20 分钟 |
| P2 | 重建 stub 组件(LayerTree / VersionControl / 4 个 lib stub) | 8 | 90 分钟 |
| P3 | 验证恢复出来的核心功能(N8N 画布 / Mark / Multi-view 等) | 9 | 90 分钟,含 API 调用 |
| P4 | UI 一致性 + 整站风格(原 21 条里的 #10 / #11 / #14) | 6 | 60 分钟 |
| P5 | 收尾(git init / 文档 / 截图归档) | 4 | 20 分钟 |

---

## P0 · 环境就绪

### T0.1 · `.env.local` API Key 配置

- **做什么**:让用户填写 `GEMINI_API_KEY`(apiyi 中转 KEY)
- **位置**:`~/Desktop/LOVARTFAKE/.env.local`
- **✅ 完成判定**:`grep "^GEMINI_API_KEY=." .env.local` 输出非空
- **截图**:不需要(内含密钥)
- **依赖**:无
- **状态**:🔴 待用户提供

### T0.2 · 加载 Chrome MCP / 截图工具

- **做什么**:Claude 加载 `mcp__claude-in-chrome__*` 和 `mcp__computer-use__screenshot` 工具
- **✅ 完成判定**:工具能调,且 `request_access` 返回 success
- **截图**:第一次截 `verifications/T0.2-baseline.png` 作为基线
- **状态**:🔴 待执行

### T0.3 · 验证项目能在桌面跑

- **做什么**:`cd ~/Desktop/LOVARTFAKE && npm run dev`,Chrome 访问 `http://localhost:4603/`
- **✅ 完成判定**:HTTP 200,页面可见(不是 500)
- **截图**:`verifications/T0.3-homepage-anonymous.png`
- **状态**:🟢 已完成(刚才 verify 过 GET / → 200)

### T0.4 · 清理 `~/package-lock.json` 污染

- **做什么**:`~/package-lock.json` 不是项目的,应该删掉(Next 警告)
- **✅ 完成判定**:Next dev 启动 log 里没有「Detected additional lockfiles」警告
- **状态**:🔴 待执行

---

## P1 · dev/build 健康度

### T1.1 · TypeScript 全量编译 0 错误

- **命令**:`./node_modules/.bin/tsc --noEmit`
- **✅ 完成判定**:`echo $?` = 0 且 stderr 空
- **状态**:🟢 已完成(刚才 verify 过)

### T1.2 · ESLint 全量 0 error(允许 warning)

- **命令**:`./node_modules/.bin/next lint`
- **✅ 完成判定**:无 `error` 级别输出
- **状态**:🔴 待执行

### T1.3 · Next.js 生产构建通过

- **命令**:`npm run build`
- **✅ 完成判定**:exit 0,生成 `.next/static/`
- **截图**:不需要,但把 build 总结存 `verifications/T1.3-build-output.txt`
- **状态**:🔴 待执行

### T1.4 · vitest 单测跑通

- **命令**:`npm run test`(目前可能因 vitest 未装而 fail)
- **✅ 完成判定**:全部 pass
- **状态**:🔴 待执行(可能要先 `npm i -D vitest`)

---

## P2 · 重建 stub 组件

### T2.1 · 重写 `lib/style-presets.ts` 真实数据

- **做什么**:把 `LayerTree` AI 工具组用到的 3 个常量补出可用值:`STYLE_PRESETS`(风格预设列表)、`SCENE_PRESETS`(场景预设)、`OUTPAINT_DIRECTIONS`(扩展方向)
- **参考**:`AUDIT_AND_PLAN.md` 风格 / 场景部分,以及 components 已恢复部分对这些常量的访问模式
- **✅ 完成判定**:
  - `tsc` 仍 0 error
  - `LayerTree` 加载时 `style-presets` 数据非空,可在 LayerTree 截图里看到风格按钮列表
- **截图**:`verifications/T2.1-style-presets.png`
- **状态**:🔴 待执行

### T2.2 · 重写 `lib/category-presets.ts` 真实数据

- **做什么**:`QuickTags` 用到的 `CATEGORY_CONFIGS`(品类配置)+ `getDefaultSize` / `getDefaultStyle`
- **参考**:截图里看到的「设计 / 品牌 / 社交媒体 / 海报 / 电商 / Logo」品类按钮 + 每个品类下的尺寸矩阵
- **✅ 完成判定**:
  - 点击「品类预设」中的品牌 → 下方展开尺寸 + 风格 + 比例
- **截图**:`verifications/T2.2-quicktags-brand.png`
- **状态**:🔴 待执行

### T2.3 · 重写 `lib/alpha-compositor.ts`、`lib/mask-compositor.ts`、`lib/merge-overlay.ts`

- **做什么**:这 3 个是 SmartCanvas 的 canvas 合成工具(Mask 半透明 overlay / Alpha 合成 / Logo overlay 烤入)
- **参考**:SmartCanvas 中对这 3 个模块的调用点
- **✅ 完成判定**:
  - `tsc` 0 error
  - 加 Logo overlay 后能看到融合在画布上(虽然不能跑生成,但 overlay 拖拽 + 渲染应该 work)
- **截图**:`verifications/T2.3-overlay-merge.png`
- **状态**:🔴 待执行

### T2.4 · 重写 `app/actions/brand-analyze.ts`

- **做什么**:接 LITE 模型分析品牌 DNA,返回结构化的 brand context
- **参考**:`recognize.ts` / `ocr-detect.ts` 的 LITE 模型调用范式
- **✅ 完成判定**:`tsc` 0 error,从 `BrandDNAEditor` 调用不报错
- **状态**:🔴 待执行

### T2.5 · 重写 `components/BrandValidator.tsx`

- **做什么**:基于品牌 DNA 检查当前画布内容是否符合品牌(配色 / 风格)
- **✅ 完成判定**:
  - 项目页右侧「品牌」tab → BrandValidator 区块可见
  - 点检查按钮不报错
- **截图**:`verifications/T2.5-brand-validator.png`
- **状态**:🔴 待执行

### T2.6 · 重写 `components/ConfirmProvider.tsx` 真正的 PS 风格弹窗

- **做什么**:当前是 `window.confirm`,要改成深色风格的自绘 modal,跟 PS 化整体一致
- **✅ 完成判定**:在「设置」里点删除选项 → 弹深色 modal(而非系统弹窗)
- **截图**:`verifications/T2.6-confirm-modal.png`
- **状态**:🔴 待执行

### T2.7 · 重写 `components/LayerTree.tsx` 第 306 行后约 700 行

- **做什么**:这是最大工作量。需要补:
  - 「画布背景」图层 + 锁定 / 可见性切换
  - 检测元素图层(已从 detectedElements 渲染,但需要 hover preview)
  - **Overlay 拖拽列表**(canvasOverlays)+ 每条带缩略图、可见、锁定、删除
  - **文字层列表**(textOverlays)+ OCR 一键分离按钮
  - **AI 工具组**:风格 / 场景 / 扩展(outpaint)/ 擦除(erase)4 个按钮,各带二级输入面板
  - 隐藏的 `<input type=file>` 用于上传 overlay
- **参考**:`AUDIT_AND_PLAN.md` 第 19 条 / `lib/store.ts` 的 store 字段 / `style-presets` 数据
- **✅ 完成判定**:
  - 项目页右侧「图层」tab → 4 组完整(标记 / 图层 / 素材 / 文字)+ AI 工具组可点开
  - 上传 overlay → 出现在「素材」组里
  - 点风格按钮 → 弹风格选择面板
- **截图**:`verifications/T2.7-layertree-full.png`
- **状态**:🔴 待执行

### T2.8 · 重写 `components/VersionControl.tsx` 真实 DB 接入

- **做什么**:接回 `app/actions/db-actions.ts` 的 `getProjectSnapshots` `createSnapshot` `deleteSnapshot`(若不存在则新写)
- **✅ 完成判定**:
  - 创建快照 → 列表出现 → 刷新页面后还在
  - 删除快照 → 列表消失
- **截图**:`verifications/T2.8-version-control.png`
- **状态**:🔴 待执行

---

## P3 · 验证恢复出来的核心功能

### T3.1 · 首页未登录态

- **做什么**:Chrome 隐身访问 `http://localhost:4603/` ,看「最近工作」是否对未登录用户隐藏
- **✅ 完成判定**:未登录时不显示项目列表(BUG-0001)
- **截图**:`verifications/T3.1-home-anonymous.png`
- **状态**:🔴 待执行

### T3.2 · 登录(Google OAuth 或测试账号)

- **做什么**:让用户走一遍登录流程
- **✅ 完成判定**:登录后能看到自己的项目列表
- **截图**:`verifications/T3.2-home-loggedin.png`
- **状态**:🔴 待执行(依赖 GOOGLE_CLIENT_ID 或绕过)

### T3.3 · /projects 页面

- **✅ 完成判定**:列表显示风格与 /project/[id] 页一致(深色 / PS 化)
- **截图**:`verifications/T3.3-projects-list.png`
- **状态**:🔴 待执行

### T3.4 · 进入项目页 /project/[id]

- **✅ 完成判定**:三栏布局可见(工具栏左 / 画布中 / 面板组右)
- **截图**:`verifications/T3.4-project-page.png`
- **状态**:🔴 待执行

### T3.5 · N8N 网状画布渲染

- **✅ 完成判定**:能看到「网状画布(N8N 式)」标题 + 至少一个节点 + 子节点挂在父节点右侧
- **截图**:`verifications/T3.5-n8n-canvas.png`
- **状态**:🔴 待执行(依赖项目里有图)

### T3.6 · Mark 点击模式

- **✅ 完成判定**:M 键切到 Mark 模式 → 点击画布 → 出现 Pin
- **截图**:`verifications/T3.6-mark-click.png`
- **状态**:🔴 待执行

### T3.7 · Mark 框选模式(用户重点要求)

- **✅ 完成判定**:Mark 模式下按住拖拽 → 出现矩形 region pin(LayerTree 里有「框选 X% × Y%」字样)
- **截图**:`verifications/T3.7-mark-region.png`
- **状态**:🔴 待执行

### T3.8 · 三视图生成(需 API key)

- **✅ 完成判定**:点底部「三视」按钮 → 30s 内画布出现 3 个角度子节点,边 label 是「视图 → 正面/侧面/背面」,且**每个子节点保留原图的所有元素**
- **截图**:`verifications/T3.8-multi-view.png`
- **状态**:🔴 待执行(依赖 T0.1)

### T3.9 · 去背 / 换景 / 擦除 / 风格 4 个 action 不报 base64 错

- **✅ 完成判定**:任意点一个 → 不报 `Base64 decoding failed`(BUG-0002)
- **截图**:`verifications/T3.9-removebg-success.png`
- **状态**:🔴 待执行(依赖 T0.1)

---

## P4 · UI 一致性 + 整站风格

### T4.1 · 整站统一深色 + PS 配色

- **做什么**:scan 所有页面,标记还有白底 / 不一致配色的页面
- **✅ 完成判定**:首页 / projects / project 三个主页面用同一套 `--ps-*` 变量
- **状态**:🔴 待执行

### T4.2 · 顶部菜单栏(`PSMenuBar`)在所有页面可见

- **✅ 完成判定**:首页和项目页都能看到「文件 编辑 视图 图像 图层 窗口 帮助」
- **截图**:`verifications/T4.2-menubar.png`
- **状态**:🔴 待执行

### T4.3 · 工具栏(`PSToolPalette`)左侧 48px 列

- **✅ 完成判定**:V/M/L/W/C/B/E/T/H/Z 工具图标可见 + 鼠标悬停有 tooltip
- **截图**:`verifications/T4.3-tool-palette.png`
- **状态**:🔴 待执行

### T4.4 · 右侧面板组 7 个 tab

- **✅ 完成判定**:图层 / 历史 / 属性 / 生成 / 品牌 / 版本 / AI 全部可点 + 切换不报错
- **截图**:`verifications/T4.4-panel-tabs.png`
- **状态**:🔴 待执行

### T4.5 · 模型切换器(同 KEY 双协议:gemini-image / gpt-image-2)

- **✅ 完成判定**:在「生成」tab 或「设置」里能看到模型下拉,切换后再生成 → 走对应的 endpoint
- **截图**:`verifications/T4.5-model-switch.png`
- **状态**:🔴 待执行

### T4.6 · /settings 设置页 0 报错

- **✅ 完成判定**:打开设置页不报 React error
- **截图**:`verifications/T4.6-settings.png`
- **状态**:🔴 待执行

---

## P5 · 收尾

### T5.1 · `git init` + 第一次 commit

- **命令**:`git init && git add -A && git commit -m "post-recovery baseline + PRD execution"`
- **✅ 完成判定**:`git log --oneline` 至少 1 条
- **状态**:🔴 待执行

### T5.2 · 用 `.gitignore` 排除 `node_modules/`、`.next/`、`.recovery_archive/jsonl/`、`*.log`

- **✅ 完成判定**:`git status` 干净;.recovery_archive 不进 git(因为有完整对话隐私)
- **状态**:🔴 待执行

### T5.3 · 把 verifications/ 截图打包索引

- **做什么**:在 `verifications/INDEX.md` 把每张截图对应到 PRD 任务编号
- **✅ 完成判定**:文件存在且每张图都有对应任务说明
- **状态**:🔴 待执行

### T5.4 · 总结报告 → 写一份 `RECOVERY_REPORT.md`

- **做什么**:写丢失多少 / 恢复多少 / 重写多少 / 仍未恢复多少 / 后续待办
- **✅ 完成判定**:文件存在,可读
- **状态**:🔴 待执行

---

## 风险 / 已知障碍

| # | 风险 | 缓解 |
|---|---|---|
| 1 | 用户没填 GEMINI_API_KEY → P3 大半任务卡住 | 先做 P1/P2/P4 不需要 API 的部分,P3 等 key |
| 2 | LayerTree 700 行重写工作量大,可能写出来跟原版有功能差距 | 先求「能用」(4 组都显示+核心交互),不强求像素级一致 |
| 3 | Google OAuth 没配置 → 无法登录测试 | 临时改 auth 配置允许 test session,或绕过 |
| 4 | Chrome MCP 工具加载失败 → 无法截图 | 兜底用 `mcp__computer-use__screenshot` 全屏截图 |

---

## 修订记录

- 2026-04-25 23:55 · v1.0 创建
