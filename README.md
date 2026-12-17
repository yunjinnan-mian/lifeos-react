# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

```
lifeos-react
├─ .gitignore
├─ eslint.config.js
├─ index.html
├─ package.json
├─ package-lock.json
├─ postcss.config.js
├─ public
│  ├─ gemini_echo.html
│  ├─ icon-512.png
│  ├─ manifest.json
│  ├─ sw.js
│  └─ vite.svg
├─ README.md
├─ src
│  ├─ App.jsx
│  ├─ components
│  │  ├─ NavButton.css
│  │  └─ NavButton.jsx
│  ├─ features
│  │  ├─ echo
│  │  │  ├─ components
│  │  │  │  ├─ ChatView.jsx
│  │  │  │  ├─ EchoHeader.jsx
│  │  │  │  ├─ ExportMenu.jsx
│  │  │  │  ├─ ImageLightbox.jsx
│  │  │  │  ├─ MessageBubble.jsx
│  │  │  │  ├─ SearchBar.jsx
│  │  │  │  ├─ SessionsHome.jsx
│  │  │  │  ├─ SessionSidebar.jsx
│  │  │  │  ├─ SyncBadge.jsx
│  │  │  │  ├─ SystemInstructionPanel.jsx
│  │  │  │  └─ Toast.jsx
│  │  │  ├─ constants.js
│  │  │  ├─ db.js
│  │  │  ├─ echo.css
│  │  │  ├─ hooks
│  │  │  │  └─ useEchoData.js
│  │  │  ├─ index.jsx
│  │  │  └─ utils
│  │  │     ├─ backup.js
│  │  │     ├─ exportHtml.js
│  │  │     ├─ exportText.js
│  │  │     ├─ format.js
│  │  │     ├─ image.js
│  │  │     ├─ markdown.js
│  │  │     ├─ parser.js
│  │  │     └─ searchIndex.js
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ FifoChart.jsx
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  ├─ ToastProvider.jsx
│  │  │  │  └─ WeekDetailDrawer.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFifoData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  ├─ FifoCenter.jsx
│  │  │  │  ├─ Journal.jsx
│  │  │  │  ├─ Notes.jsx
│  │  │  │  └─ Settings.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ AiClassifyModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ RuleModal.jsx
│  │  │  │  ├─ SubscriptionModal.jsx
│  │  │  │  └─ TransferModal.jsx
│  │  │  └─ utils
│  │  │     ├─ catMap.js
│  │  │     ├─ constants.js
│  │  │     └─ formatters.js
│  │  └─ wardrobe
│  │     ├─ components
│  │     │  ├─ AnnotateSection.jsx
│  │     │  ├─ CategorySection.jsx
│  │     │  ├─ ClosetSection.jsx
│  │     │  ├─ ImmersiveOverlay.jsx
│  │     │  ├─ KnowledgeSection.jsx
│  │     │  ├─ modals
│  │     │  │  ├─ ItemModal.jsx
│  │     │  │  ├─ NoteModal.jsx
│  │     │  │  ├─ TransferModal.jsx
│  │     │  │  ├─ TypeModal.jsx
│  │     │  │  └─ ZoneModal.jsx
│  │     │  ├─ StatsSection.jsx
│  │     │  ├─ WardrobeHeader.jsx
│  │     │  └─ WardrobeTabs.jsx
│  │     ├─ constants.js
│  │     ├─ hooks
│  │     │  └─ useWardrobeData.js
│  │     ├─ index.jsx
│  │     ├─ utils
│  │     │  └─ imageUtils.js
│  │     └─ wardrobe.css
│  ├─ index.css
│  ├─ lib
│  │  ├─ config.js
│  │  ├─ db.js
│  │  └─ firebase.js
│  ├─ main.jsx
│  └─ pages
│     ├─ EchoPage.jsx
│     ├─ FinancePage.jsx
│     ├─ HomePage.css
│     ├─ HomePage.jsx
│     └─ WardrobePage.jsx
├─ tailwind.config.js
├─ task_progress.md
├─ vercel.json
├─ vite.config.js
├─ Firebase开发文档
└─ 编码指南
```

---

## 对话存档（Gemini Echo）模块

路由 `/echo`（`src/pages/EchoPage.jsx` → `src/features/echo/`），主页入口直连（`HomePage` 的 `to: '/echo'`）。
`public/gemini_echo.html` 只是一个跳转存根（`location.replace('/echo')`），可随时删除。

### 数据契约（跨模块，改前先看 `db.js` / `constants.js`）

- Firestore `notes`（受 Firebase 宪法约束，不新建集合）：`domain = 'explore'`，
  `type = 'gemini_echo_session'`（会话元数据）/ `'gemini_echo_group'`（分组 / 文件夹）。
- 分组文档用 `kind` 区分层级：`kind = 'group'`（装会话）或 `'folder'`（装分组）；
  `parentId` 指向所属文件夹（`null` 表示最外层）。层级最多两层：文件夹 → 分组 → 会话。
  旧文档没有这两个字段时按「最外层的普通分组」处理（`db.loadGroups` 会补齐）。
- Storage：`sessions/{sessionId}.json`（正文，已剥离 base64）、`attachments/{sessionId}_{imgId}.webp`（图片）。
- 正文懒加载：列表只拉元数据，打开会话时才用 `getBytes` 取 turns JSON。
- 衣橱「搭配笔记」订阅必须继续过滤 `domain === 'explore' && type.startsWith('gemini_echo')`
  （`useWardrobeData.js`），否则会话 / 分组会混进衣橱笔记。

### 整库备份（ZIP）

`Gemini-Echo-Backup-YYYY-MM-DD.zip` = `manifest.json`（`sessions[]` 元数据 + `groups[]` + `turnsFile` 指针）
+ `sessions/<会话名>.json`（同名自动加 `(2)` / `(3)`；恢复以 manifest 里的 `id` 为准）。
包内只有文字 + 图片 URL 引用，不内嵌图片二进制。某个会话正文读取失败不会中断备份：
优先用本地已加载内容兜底，仍拿不到则该条 `turnsFile: null`，并用 Toast 提示跳过了哪些会话。
**目前只实现导出，没有恢复。**

### 改 Echo 时要守住的约束

- 正文用 `@tanstack/react-virtual` 虚拟滚动，搜索命中靠 `activeTurnIndex` 定位，不要退回全量渲染。
- 搜索走 `utils/searchIndex.js` 的 WeakMap 缓存（按 turns 身份），全局最多 300 条（`MAX_GLOBAL_RESULTS`）。
- System Prompt 输入只写组件 state + `systemDraftRef`，800ms 防抖 / 失焦 / 卸载时才落库。
- 图片统一走 Storage（两级 WebP 压缩），上传失败回滚，不保留 base64 兜底。
