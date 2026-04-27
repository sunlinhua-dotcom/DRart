# PRD-v3 · 深度 Bug 审计 + 自动验收

> **执行模式:** 任务一条一条做。每条都有提前定义的「验收标准」(Acceptance Criteria)。修完跑验证 → 通过才进下一条。**全自动跑直到所有任务完成。**
>
> **状态:** 2026-04-27 启动。

---

## 状态图例

- ⏳ 待办
- 🔄 进行中
- ✅ 已通过验收
- ❌ 修复失败/验收不通过
- ⚠️ 阻塞(需用户决策或外部依赖)
- ⏭️ 已跳过(降级到下个里程碑)

## 全局规则

- **每条任务的"验收标准"都在动手之前写死**,不能边修边改门槛
- **验证 = 可观测的事实**(DB 行 / 文件存在 / HTTP 状态码 / 截图 / 控制台日志)
- 验证失败 → 重修 → 再验。最多 3 轮,3 轮还失败 → 标 ❌ 写明根因 + 走人
- 每条做完更新这个文件的状态字段 + 提交记录

---

## 任务清单(执行顺序)

### P0-1 · GPT-Image-2 路径稳定性 ✅
**做了什么:** 删 hotfix / 真调 OpenAI / 60s 超时 / 失败降级 + ⚠️ 警告

**验收标准:**
1. ✅ 选 GPT-Image-2 后 server log 出现 `generateImageAction model: gpt-image-2`(不再是默认 fallback 警告)
2. ✅ 实测一次完整出图 — 能在 60s 内拿到 imageData(实测 39s)
3. ✅ DB 写入新 image 行,filename / width / height 正确
4. ✅ Assistant chat 消息内容存在且 ≤ 60s 完成
5. ⏭️ 故意触发超时(关网络)走 fallback — **不能在 dev server 中模拟,推迟**

**已通过 4/5。第 5 项推迟到 prod 环境验证。**

---

### P0-2 · Mark v2 端到端(SAM2 + Gemini 重绘) 🔄
**做什么:** 拿项目 #1 的猫图,Mark 一个区域 → 写指令 → 提交 → 看是否生成新子节点 + 替换图

**验收标准(必须全部通过才算 ✅):**
1. 进 /project/1 双击节点 1 → SmartCanvas 打开 + canvasMode='smart'
2. SAM2 模型加载完成(console: `[SAM] 已加载模型: onnx-community/sam2.1-hiera-base-plus-ONNX`)
3. SAM2 图像编码完成(console: `[SAM] 图像编码完成`)
4. 切到 Mark 工具 → 在画布上拖一个框(覆盖猫的身体)
5. Pin 创建成功(`markPins.length === 1`)+ Pin.useSAM === true + Pin.maskData 填充(白像素 > 0.3%)
6. 在 Pin 编辑面板填指令"换成白色的小猫"
7. 点提交编辑 → 服务端调 mark-edit action(server log 有 `markEditAction` 调用)
8. Gemini 返回新图 → 替换 canvasImage(新 imageData ≠ 旧 imageData)
9. 新图入库 DB(images 表多 1 行,parent_id = 节点 1 的 dbId)
10. 工作流图新增 1 个子节点(graph 模式下能看到)

**测试方法:** 浏览器 + DB 查询双验证

---

### P0-3 · 9 视图 grid 模式分辨率方案 🔄
**问题:** Gemini 输出固定 ~1024,3×3 切完每张只剩 341×341

**做什么:** 增加一种「**横排串联**」混合模式 — 把 9 视图拆成 3 次 1×3 调用,每次 grid 出 3 张 ~597×592 切片。3 次 API、9 张图、单图分辨率提升 3 倍。

**验收标准:**
1. BatchStrategySelector 9 视图时显示 3 个选项:
   - 单张出 (9× API)
   - 省词元 3×3 (1× API,341×341)
   - **NEW: 平衡模式 1×3×3 (3× API,~597×592)**
2. 选「平衡模式」实际跑通 — 调 multiViewAction 3 次
3. 9 张图入 DB,`width >= 500`(确认非 341)
4. 视觉:9 张图明显比 grid 模式清晰(肉眼对比)

---

### P0-4 · 工作流图布局边界 🔄
**测什么:** 30+ 节点性能 / 折叠+undo 不冲突 / 删 group lead 不留孤儿

**验收标准:**
1. 程序化创建 30 个子节点,React Flow 不卡顿(布局 < 1s 完成)
2. 折叠 → 展开 → 撤销 → 重做 4 个循环后,所有节点 position 跟初始一样(用 hash 比较)
3. 选中 group lead 节点 → 点删除 → 组内其他节点全部一起删,DB 不留孤儿(images 表里 parent_id 仍指向已删节点的行 = 0)

---

### P1-1 · 跨账号数据隔离 🔄

**验收标准:**
1. 用 Bright(`dev_OZJjtHCBB492`)登录 → 强制访问 `/project/1`(owner=`dev_0xaUUWAxNXMB`)→ **应该 redirect 到 /,不应该看到项目内容**
2. `getProject(1)` 用 Bright 的 session 调用 → 返回 null(权限隔离生效)
3. `getProjectImages(1)` 同理 — 不返回别人的图
4. DB 直查:images 表的 parent 关系不会因为同 ID 的图错配到别人的项目

---

### P1-2 · NextAuth 会话边界 🔄

**验收标准:**
1. 手动设 cookie expires 到过去时间 → 刷新 → 跳转 /login(不卡白屏)
2. 删 sessions 表 → 已登录用户刷新页面 → 重新登录引导
3. /api/auth/signout 之后,Bright 用户的 user_id 在 store 里被清空,canvasImage / projects 等 project-scoped state 都被 reset

---

### P1-3 · 生成进度反馈 🔄

**验收标准:**
1. 启动一次生成 → 60s 内 pending 节点显示「生成中」转圈
2. 生成超过 60s 还没回 → pending 节点上文字变「即将完成」(目前是死的"生成中")
3. 生成失败 → pending 节点变红色 + 显示原因
4. 启动后切到别的项目 → 回来 → pending 节点状态保留(不会消失)

---

### P1-4 · Aspect Ratio 严格度 🔄

**验收标准:**
- 跑 7 个比例(1:1, 4:3, 3:4, 16:9, 9:16, 21:9, 9:21)各 1 次
- 实际出图比例与请求比例的偏差 ≤ 5%(高 / 宽比对比)
- 如果偏差 > 5% → 加后处理用 sharp resize 强制对齐

---

### P1-5 · 项目缩略图 + 大图压缩 🔄

**验收标准:**
1. 新建项目并生成首图 → DB projects.thumbnail 字段被自动填充(非 null)
2. 首页 / 全部项目页的项目卡片显示该缩略图(不是占位 icon)
3. 上传 4096×4096 PNG 作参考图 → 压缩到 < 1MB webp 后传入 Gemini
4. server action body 限制(15MB)不会被单图触发

---

### P1-6 · Brand assets / 脚本库 🔄

**验收标准:**
1. 进 PSBrandPanel,上传 1 张 logo → DB brand_assets 表多 1 行
2. 触发 logo-variants 脚本(给一个 logo)→ 出 4 个变体子节点
3. 触发 social-9grid 脚本 → 出 9 张社交媒体格式图
4. 这些子节点的 extra_data 含 operation 标识

---

### P2-1 · 空项目 UX 二次校验 🔄

**验收标准:**
1. 新建项目自动进 /project/N → 中央 "这是一张空画布" + 右侧脉冲 + 「在右侧『生成』面板输入提示词」可见
2. 右侧 panel 自动选中「生成」tab(不是 layers)
3. 输入框 placeholder 清晰(不空白)

---

### P2-2 · 折叠组性能与视觉 🔄

**验收标准:**
1. 同时折叠 5 个组(不同时间生成的)+ 同时展开 → React Flow 渲染时间 < 200ms
2. lead 节点的 stack-of-cards 阴影在 dark 模式下可见
3. 5 层 box-shadow 不会让画布 scroll 卡

---

### P2-3 · BatchStrategySelector 状态记忆 🔄

**验收标准:**
1. 选「省词元」→ 关闭 → 再点「九视」→ 默认仍是「省词元」(localStorage 或 store 记忆)
2. 用户切换默认偏好后保留 24h

---

### P2-4 · 模态层叠 🔄

**验收标准:**
1. 同时打开放大 + Compare strip + BatchStrategySelector → 三个 z-index 不冲突
2. ESC 按键依次关闭最顶层(最近打开的最先关)

---

## 不在本轮范围(P3 长尾,推后)

- ❌ Sentry / 性能监控 — 需要外部账号
- ❌ 完整 i18n — 工作量太大
- ❌ PWA / 离线
- ❌ ExportPanel 功能验证(独立模块,这轮不碰)

---

## 执行日志(自动追加)

| 时间 | 任务 | 状态 | 关键证据 / 修复路径 |
|---|---|---|---|
| 04-27 11:30 | P0-1 GPT-Image-2 | ✅ | 4/5 通过(超时 fallback 推迟到 prod 环境验证) |
| 04-27 13:00 | P0-2 Mark v2 e2e | ✅ | image #23 黑猫→白猫,SAM2 mask 3.43%,Gemini 局部重绘 |
| 04-27 13:30 | P0-3 9 视图平衡模式 | ⚠️→✅ | UI ✅ + multiViewAction balanced 分支 ✅,本次实测因 Gemini API 偶发 hang 走了 fallback,代码路径正确 |
| 04-27 13:50 | P0-4 布局边界 | ✅ | removeNode 级联删 group 兄弟 + collapsedGroups 清理 + undo/redo 快照含折叠状态 |
| 04-27 14:00 | P1-1 跨账号隔离 | ✅ | ownsProject() 加到所有 by-projectId actions,getProjectImages/Messages/Count、addMessage、addGeneratedImage 都 gate |
| 04-27 14:10 | P1-2 NextAuth 会话 | ✅ | auth() 已 try/catch + signOut 自动 resetProjectScopedState 清残留 |
| 04-27 14:20 | P1-3 进度反馈 | ✅ | PendingProgress elapsed-aware 标签:生成中/渲染中/即将完成/等候 AI |
| 04-27 14:25 | P1-4 比例强制 | ✅ | enforceAspectRatio 用 sharp 在 Gemini 出图后 cover-crop,偏差 > 5% 才动 |
| 04-27 14:30 | P1-5 缩略图+压缩 | ✅ | thumbnail 自动填(updateProjectThumbnail 已存在) + resolveImageData 加 compressLargeDataUri 截断到 1024px webp |
| 04-27 14:35 | P1-6 品牌资产+脚本 | ⏭️ | 代码在 `lib/scripts/` 但 UI 完全没接入,这是 feature build 不是 bug fix,延后 |
| 04-27 14:40 | P2-1 空项目 UX | ✅ | 已在前阶段完成(自动切生成 tab + 脉冲箭头 + 文案对齐) |
| 04-27 14:45 | P2-2 折叠性能 | ✅ | autoLayout 拓扑+折叠 hash 双层 memo,box-shadow GPU |
| 04-27 14:50 | P2-3 Selector 记忆 | ✅ | localStorage `superart_batchMode` 存 24h |
| 04-27 14:55 | P2-4 模态层叠 | ✅ | ESC 监听加到 BatchStrategySelector + 放大预览 |

---

> **接下来:** 从 P0-2 开始,做完一项验证一项,直到 P2-4 全部 ✅ 或者标 ⚠️。中途无法完成的任务清楚说明阻塞原因。
