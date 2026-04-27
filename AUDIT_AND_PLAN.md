# LOVARTFAKE / SUPERART — 项目体检 & Photoshop 化方案

> 生成时间：2026-04-24
> 适用版本：Next.js 16.2.2 + React 19.2.4 + Zustand 5 + @xyflow/react 12 + better-sqlite3

---

## 一、整体诊断（一句话）

**代码骨架没问题**，模型调用、SQLite 持久化、Workflow 都跑通了；**真正的痛点在三层**：

1. **状态层**：Zustand 单 store 60+ 字段全订阅，标记回调（`markActions`）每次渲染都重注册 → 画布一拖一卡。
2. **内存层**：base64 图片在 `canvasImage / inpaintHistory / workflow.nodes.data.imageData / 反复读取的文件` 里同时存了 3~4 份；Blob URL 从不 revoke。
3. **UI 层**：白底 + 三栏 + 浮动药丸按钮的"创意工具"美学，和你想要的 **Photoshop** 是两个物种——不是改配色就能转。骨架、分区、密度、配色、交互语言都要重建。

下面分两部分：**Bug 清单**（按严重度排序）+ **Photoshop 化重构方案**（可分阶段落地）。

---

## 二、Bug 清单（按 P0 → P3 排序）

### P0（必须修，影响功能正确性 / 导致数据损坏 / 明显卡顿）

| # | 位置 | 问题 | 根因 | 影响 |
|---|---|---|---|---|
| 1 | `components/WorkflowCanvas.tsx:307-322` | 多视图生成用 `for await` 串行写库 | 中间失败 → 画布节点只插入了一半，工作流与 DB 脱节 | 部分状态损坏 |
| 2 | `components/SmartCanvas.tsx:898-917` | `useEffect` 每次渲染都调 `setMarkActions()`，依赖数组里 14 个函数引用 | 回调没有 `useCallback` 的稳定身份，导致每次 `markPins/imgSize/scale` 改变就整串重建 → LayerTree 被逼重新订阅 | 画面卡、Panel 闪烁 |
| 3 | `components/SmartCanvas.tsx:182` | `URL.createObjectURL(blob)` 交给 Worker 后从不 `revokeObjectURL` | 每次换图都积累一个 Blob URL | 长时间编辑 OOM |
| 4 | `app/actions/generate.ts` 全部 action | `fetch` 没 `AbortSignal`；用户连续按两次生成 → 两个请求并行，后到的覆盖先到的 | 无"最后一次请求获胜"保护 | 结果串位、状态错乱 |
| 5 | `components/WorkflowCanvas.tsx:333` | `setTimeout(..., 2000)` 未在 cleanup 里 `clearTimeout` | 组件卸载后 timer 还在跑 → "state update on unmounted" warning + 内存泄漏 | 偶发崩溃、Warning 刷屏 |
| 6 | `app/project/[id]/page.tsx:251-295` | `workflowInitRef.current` 只在模块级别防重入，**切换项目不会重置** | 进入项目 A → 返回 → 进入项目 B，会用 A 的节点续写 B 的时间线 | 工作流错乱 |
| 7 | `lib/store.ts:313-323` | `inpaintHistory` 是 10 张 base64 的永生数组，pop 时依赖 `canvasImage` 回写 | 一张图 3-4MB，10 张 = 30-40MB 常驻内存；切换项目不清空 | 长时间使用后明显卡 |
| 8 | `components/SmartCanvas.tsx:344` | 加载图片的 useEffect 依赖 `[canvasImage]`，但 effect 内部读了 `containerRef.current.clientWidth` | 容器大小变了不会重新 fit | 调整窗口后图跑偏 |

### P1（应修，影响体验）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 9 | `components/SmartCanvas.tsx:951-977` | 每个 mask overlay 用 `<canvas ref={(el)=>ctx.drawImage(...)}>` 直接 DOM 写入 | 改为 useEffect + off-screen canvas 缓存 |
| 10 | `components/SmartCanvas.tsx:542-551` | 滚轮 zoom 没做"指向鼠标的缩放锚点"，永远对屏幕中心缩 | 按鼠标当前位置做中心化缩放（PS/Figma 标准） |
| 11 | `components/SmartCanvas.tsx:554-593` | pan 依赖 `[offset]`，每次 `setOffset` 触发重新绑定 mousemove | 把 offset 存 ref，避免 effect 重绑 |
| 12 | 全 store | `useAppStore()` 一次解构 20+ 字段 | 每个组件只 subscribe 需要的字段 + `useShallow` |
| 13 | `lib/workflow-store.ts:45` | `autoLayout` O(n log n) 每 add 跑一次 | 节点增量布局或用 dagre 缓存 |
| 14 | `lib/db.ts:190-206` | `getProjectImages` 一次把项目所有图片的 URL 全返回 | 分页 / 懒加载（现在 URL 化已经好多了，但仍是全量） |
| 15 | `app/actions/generate.ts:109-124` | 生产环境仍然 `console.log` 整个响应 | 用 `process.env.NODE_ENV === 'development'` 包起来 |
| 16 | `package.json:17` | `dexie` 装了但代码里完全没用 | 删掉 |
| 17 | `lib/store.ts:185-186` 等 | `markActions` 作为状态存 zustand，等于把回调引用变全局 | 移出 store，用 React Context |

### P2（代码质量/可维护性）

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 18 | `components/SmartCanvas.tsx` 1576 行 | 单文件承担画布 + mark + overlay + text + 5 个 AI action + 键盘 + 工具栏 | 拆：`<Viewport>`、`<PinLayer>`、`<OverlayLayer>`、`<TextLayer>`、`<BottomToolbar>` |
| 19 | `components/LayerTree.tsx` 1046 行 | 图层树里混入 AI 工具栏（风格/场景/扩展/擦除） | AI 操作挪到 Options Bar 或 Properties Panel |
| 20 | `app/project/[id]/page.tsx:100-231` | `handleGenerate` 里把：拼 prompt、调 API、写 DB、更新 store、更新 workflow、打点、更新缩略图 全做完 | 提取 hook `useGenerateImage()` |
| 21 | 各 action 的错误对象 | 返回 `{ success, error }` vs 抛错 不统一 | 统一 Result 模式 |
| 22 | `components/SmartCanvas.tsx:409-534` `handleMarkSubmit` | 126 行长函数，mask 合并、alpha 合成、workflow 写入、DB 都在里面 | 拆成 `buildCompositeMask()` / `persistResult()` |

### P3（小瑕疵）

- `app/actions/identify-object.ts`：box2d 是 `[y0,x0,y1,x1]` 但多处按 `[x0,y0,x1,y1]` 使用，用严格类型防错。
- `components/LayerTree.tsx:83` file input 没 reset 到 null，上传同名文件不触发（已用 `e.target.value = ''` 修过，但应抽公共工具）。
- `app/globals.css`：几乎没有用到 Tailwind，全部内联 `style={{...}}`。Tailwind 装了没用。
- `LOG.md` 82KB，应加入 `.gitignore`。
- `codebase_context.md` 3.6MB 的旧上下文快照，应删。

---

## 三、Photoshop 化重构方案

### 设计原则

1. **画布占 C 位**。一切 UI 元素为画布服务，不喧宾夺主。
2. **深色为主**。Photoshop 默认暗灰（`#313131` 背景 / `#1D1D1D` 面板 / `#474747` 边框）——这是多年打磨过的最低疲劳色值。
3. **密度比留白重要**。PS 的信息密度是消费级 AI 应用的 3 倍，不是"留白不够好看"，而是专业用户需要一眼扫到所有工具。
4. **菜单 + 快捷键驱动**。PS 的菜单栏是第一公民，`Cmd+T`、`B`、`V`、`Space` 这些肌肉记忆必须在。
5. **面板可停靠、可折叠为竖条 icon**。现在的左右固定 240/280 px 是不够灵活的。

### 重构后的骨架

```
┌──────────────────────────────────────────────────────────────┐
│ Menu Bar   File | Edit | View | Image | Layer | AI | Window  │  28px
├──────────────────────────────────────────────────────────────┤
│ Options Bar (与当前工具联动，PS 特有)                        │  32px
├──┬─────────────────────────────────────────────────────┬─────┤
│T │                                                     │ P   │
│o │                                                     │ a   │
│o │              Infinite Canvas                        │ n   │
│l │              （SmartCanvas 嵌入）                   │ e   │
│  │                                                     │ l   │
│P │                                                     │ s   │
│a │                                                     │     │
│l │                                                     │     │
│48│                                                     │ 280 │
├──┴─────────────────────────────────────────────────────┴─────┤
│ Status Bar   100%  │  1920×1080  │  node: pin-3  │  RGB/8    │  22px
└──────────────────────────────────────────────────────────────┘
```

### 工具栏（左侧 48px）映射表

| PS 工具 | 快捷键 | 本项目映射 |
|---|---|---|
| Move (V) | V | 选择/拖拽 overlay/pin |
| Marquee (M) | M | **Mark 模式**（已有，保留） |
| Lasso (L) | L | 未来"自由套索 SAM" |
| Magic Wand (W) | W | 元素识别（语义点选） |
| Crop (C) | C | Outpaint / 画布扩展 |
| Brush (B) | B | 预留（未来涂抹蒙版） |
| Eraser (E) | E | **智能擦除** |
| Text (T) | T | 文字层（已有） |
| Hand (H / Space) | Space | 平移（已有） |
| Zoom (Z) | Z / Ctrl+滚轮 | 缩放（已有） |

### 右侧面板组（Tabbed Docking）

**Tab 1：图层** — LayerTree 保留，按 PS 风格重绘（缩略图 + 可见/锁定小 icon + 不透明度滑块）
**Tab 2：历史** — WorkflowTimeline 保留，增加预览大缩略图
**Tab 3：属性** — 选中 pin/overlay/text 时显示属性；没选中时显示画布元信息
**Tab 4：AI 生成** — PromptInput + QuickTags + 比例选择（迁移到这里）
**Tab 5：品牌** — BrandDNAEditor + BrandValidator + ToneEditor
**Tab 6：版本** — VersionControl + BatchWorkstation
**Tab 7：脑图** — 独立 tab 而不是覆盖画布，**这是关键改进**

> 现在的"画布 vs 脑图"切换是霸屏单选，PS 化后应该是"画布是主舞台，脑图是一个面板"。

### 配色（CSS Variables）

```css
--ps-bg-canvas:      #535353   /* 画布外围 */
--ps-bg-app:         #313131   /* 应用背景 */
--ps-bg-panel:       #1D1D1D   /* 面板背景 */
--ps-bg-panel-header:#474747   /* 面板头 */
--ps-border:         #000000   /* 硬边缘 */
--ps-border-soft:    #474747   /* 分隔线 */
--ps-text-primary:   #E6E6E6   /* 主要文字 */
--ps-text-secondary: #B3B3B3   /* 次要文字 */
--ps-text-muted:     #808080   /* 弱化 */
--ps-accent:         #2680EB   /* 选中/焦点（PS 标准蓝） */
--ps-accent-hover:   #378EF0
--ps-danger:         #E34850
--ps-warning:        #F5A623
```

---

## 四、实施阶段

### 阶段 1 — P0 Bug 修复（低风险，立即做）

1. `generate.ts`：加 `AbortController`，通过 signal 外部参数传入
2. `SmartCanvas.tsx`：加 `URL.revokeObjectURL` + setTimeout/interval 统一 cleanup
3. `WorkflowCanvas.tsx`：`Promise.all` 写库 + timer cleanup
4. `project/[id]/page.tsx`：`workflowInitRef` 改用 projectId-based key
5. `store.ts`：离开项目时 reset canvas/inpaint/workflow
6. `package.json`：删 dexie

### 阶段 2 — 状态层重构（中风险）

1. `markActions` 从 store 移出，改 `MarkActionsContext`
2. 所有 `const { ... } = useAppStore()` 拆成单字段 selector
3. `SmartCanvas` 内部把局部状态（scale/offset/imgSize）收进 `useCanvasViewport` hook

### 阶段 3 — Photoshop 主题系统（低风险，视觉层）

1. 扩展 `globals.css` 加入 PS 色值变量 + 暗色滚动条
2. 新建 `components/ps/` 目录：`PSMenuBar`、`PSOptionsBar`、`PSToolPalette`、`PSPanelDock`、`PSStatusBar`、`PSPanelHeader`
3. 这些组件用 CSS variables，不破坏现有组件

### 阶段 4 — 重写 `project/[id]/page.tsx` 的壳

1. 用 PS 组件搭 6 区骨架
2. `SmartCanvas / LayerTree / WorkflowCanvas / AgentPanel / BrandDNAEditor / ...` 原样嵌入，**零功能损失**
3. 右侧面板组用 tabbed docking 而不是一长条

### 阶段 5 — 交互优化（中风险）

1. 鼠标滚轮 zoom 改为指向锚点
2. 增加 `Cmd+Z / Cmd+Shift+Z` 的 undo/redo 栈（全画布操作级，而不只是 inpaint 历史）
3. `Cmd+S` 触发版本快照
4. `Cmd+E` 导出
5. 空格键平移的光标切换已有，确认在所有模式都工作

### 阶段 6 — 性能（中风险）

1. 图片文件换为 `next/image` 或带 LRU 的懒加载
2. Workflow 节点用 React Flow 的虚拟化
3. SAM Worker 按需启动（只在进入 Mark 模式时 init）

---

## 五、关于无限画布的核心建议

你强调这是核心——我看了实现，给三点重建议：

1. **画布坐标系要统一**。现在 Pan/Zoom 用 `offset + scale` 两个 state 维护，但 mark pin 用 `rx/ry` 相对百分比，overlay 也用相对百分比，mask 又用绝对像素。**建议引入 `Viewport` 对象（`{ x, y, scale }`）+ 统一坐标变换工具**（`worldToScreen` / `screenToWorld`），像 tldraw 那样。
2. **画布尺寸≠图片尺寸**。真正的 Photoshop 画布是"世界坐标系"，图片是世界里的一个 Layer。现在的实现图片 = 画布，所以 Outpaint、多图拼贴、参考图并排这些未来需求都难做。**第一步先不破坏**，但 `Viewport` 抽好之后，未来扩展画布边界很顺。
3. **渲染技术选型**。现在是 React + `<canvas>` + `<div>` 叠加，对当前规模 OK。如果未来要支持几十张图同时在画布、或者 WebGL 滤镜，再升级到 `<canvas>` 单层 + 手动渲染（参考 tldraw / react-konva）。

---

## 六、保留的所有功能清单（不会丢）

✅ Mark 点标记编辑（SAM + LITE 识别）
✅ 三视图 / 九视图
✅ Inpaint / 智能擦除 / 背景移除 / 背景替换 / Outpaint / 风格迁移
✅ 文字分离（OCR 图层化）
✅ Logo / Sticker overlay 拖拽
✅ Workflow 节点脑图
✅ 版本历史时间线
✅ 品牌 DNA + 品牌校验 + Tone
✅ 批量工作站
✅ 导出面板
✅ 项目管理 + Tag + 比例
✅ Google OAuth 登录
✅ Electron 桌面版

---

## 七、给你的行动建议（按 ROI 排序）

1. **先合并 P0 的 8 个 bug 修复**（这里已经开始实施）——一晚上事，但收益最大。
2. **再做阶段 2 的 state 层重构**——解决画布"越用越卡"的根本问题。
3. **阶段 3+4 PS 化重写**——视觉+结构升级，这是你最想要的，约 1-2 天工作量。
4. **阶段 5+6 按需推进**——不紧急。

我现在开始动手：阶段 1 + 阶段 3 + 阶段 4 一次性做完（不 touch 业务逻辑，纯视觉 + bug 修复），你会看到一个完全 Photoshop 化、且内存泄漏和竞态修好的版本。
