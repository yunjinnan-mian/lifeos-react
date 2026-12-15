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
├─ .history
│  ├─ index_20260304221756.html
│  ├─ index_20260305001050.html
│  ├─ index_20260305003214.html
│  ├─ public
│  │  ├─ manifest_20260304223503.json
│  │  ├─ manifest_20260305001015.json
│  │  ├─ manifest_20260305003315.json
│  │  ├─ sw_20260304223503.js
│  │  └─ sw_20260305001609.js
│  └─ src
│     ├─ App_20260304211642.css
│     ├─ App_20260304221756.jsx
│     ├─ App_20260304222942.jsx
│     ├─ App_20260304233332.jsx
│     ├─ App_20260304233502.jsx
│     ├─ App_20260304233511.jsx
│     ├─ App_20260304234916.jsx
│     ├─ App_20260305002310.jsx
│     ├─ App_20260305002806.css
│     ├─ engine
│     │  ├─ mapEngine_20260304221756.js
│     │  ├─ mapEngine_20260305003925.js
│     │  └─ mapEngine_20260305004112.js
│     ├─ features
│     │  ├─ finance
│     │  └─ wardrobe
│     │     ├─ components
│     │     │  ├─ WardrobeHeader_20260304231750.jsx
│     │     │  └─ WardrobeHeader_20260305000746.jsx
│     │     ├─ hooks
│     │     │  ├─ useWardrobeData_20260304231435.js
│     │     │  ├─ useWardrobeData_20260304234111.js
│     │     │  ├─ useWardrobeData_20260304234132.js
│     │     │  ├─ useWardrobeData_20260304234137.js
│     │     │  └─ useWardrobeData_20260304234628.js
│     │     ├─ wardrobe_20260304231435.css
│     │     └─ wardrobe_20260305002255.css
│     └─ styles
│        ├─ main_20260304221756.css
│        └─ main_20260304222635.css
├─ eslint.config.js
├─ index.html
├─ package-lock.json
├─ package.json
├─ public
│  ├─ dashboard.html
│  ├─ finance.html
│  ├─ gemini_echo.html   (旧入口跳转存根 → /echo)
│  ├─ home.html
│  ├─ icon-512.png
│  ├─ lifenav.js
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ vite.svg
│  └─ zpix.woff2
├─ README.md
├─ src
│  ├─ App.css
│  ├─ App.jsx
│  ├─ assets
│  │  └─ react.svg
│  ├─ components
│  │  ├─ CatBar.jsx
│  │  ├─ ConfirmModal.jsx
│  │  ├─ EditPanel.jsx
│  │  ├─ HUD.jsx
│  │  ├─ InvGrid.jsx
│  │  ├─ ManagePanel.jsx
│  │  ├─ MapCanvas.jsx
│  │  ├─ StatsModal.jsx
│  │  ├─ Toast.jsx
│  │  ├─ ZoneDetailModal.jsx
│  │  └─ ZoneNewModal.jsx
│  ├─ config.js
│  ├─ engine
│  │  └─ mapEngine.js
│  ├─ features
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  └─ WordCloud.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useCharts.js
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  └─ Journal.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ CategoryModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ ReceiptModal.jsx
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
│  ├─ firebase.js
│  ├─ index.css
│  ├─ main.jsx
│  ├─ styles
│  │  └─ main.css
│  └─ utils
│     └─ photo.js
└─ vite.config.js

```
```
lifeos-react
├─ .history
│  ├─ index_20260304221756.html
│  ├─ index_20260305001050.html
│  ├─ index_20260305003214.html
│  ├─ public
│  │  ├─ manifest_20260304223503.json
│  │  ├─ manifest_20260305001015.json
│  │  ├─ manifest_20260305003315.json
│  │  ├─ sw_20260304223503.js
│  │  └─ sw_20260305001609.js
│  └─ src
│     ├─ App_20260304211642.css
│     ├─ App_20260304221756.jsx
│     ├─ App_20260304222942.jsx
│     ├─ App_20260304233332.jsx
│     ├─ App_20260304233502.jsx
│     ├─ App_20260304233511.jsx
│     ├─ App_20260304234916.jsx
│     ├─ App_20260305002310.jsx
│     ├─ App_20260305002806.css
│     ├─ App_20260308181649.jsx
│     ├─ App_20260308181821.jsx
│     ├─ App_20260308181919.jsx
│     ├─ App_20260308185638.css
│     ├─ App_20260308185708.css
│     ├─ App_20260308185733.css
│     ├─ App_20260308200127.jsx
│     ├─ App_20260308200220.jsx
│     ├─ App_20260308200235.jsx
│     ├─ App_20260308200250.jsx
│     ├─ App_20260308200312.jsx
│     ├─ App_20260308200337.jsx
│     ├─ App_20260308200609.jsx
│     ├─ App_20260308200635.jsx
│     ├─ App_20260308202811.jsx
│     ├─ App_20260308202846.jsx
│     ├─ components
│     │  ├─ ZoneNewModal_20260306193057.jsx
│     │  └─ ZoneNewModal_20260308195950.jsx
│     ├─ config_20260306193057.js
│     ├─ config_20260308195849.js
│     ├─ engine
│     │  ├─ mapEngine_20260304221756.js
│     │  ├─ mapEngine_20260305003925.js
│     │  ├─ mapEngine_20260305004112.js
│     │  └─ mapEngine_20260308195923.js
│     ├─ features
│     │  ├─ exploration
│     │  │  ├─ exploration_20260308200019.css
│     │  │  ├─ exploration_20260308205726.css
│     │  │  ├─ exploration_20260308205849.css
│     │  │  ├─ exploration_20260308211156.css
│     │  │  ├─ exploration_20260308211250.css
│     │  │  ├─ exploration_20260308211310.css
│     │  │  ├─ exploration_20260308211316.css
│     │  │  ├─ exploration_20260308211322.css
│     │  │  ├─ index_20260308200021.jsx
│     │  │  ├─ index_20260308204419.jsx
│     │  │  ├─ index_20260308205716.jsx
│     │  │  ├─ index_20260308205753.jsx
│     │  │  ├─ index_20260308205758.jsx
│     │  │  ├─ index_20260308205804.jsx
│     │  │  ├─ index_20260308205825.jsx
│     │  │  ├─ index_20260308205910.jsx
│     │  │  ├─ index_20260308210718.jsx
│     │  │  └─ index_20260308211139.jsx
│     │  ├─ finance
│     │  │  ├─ finance_20260308174732.css
│     │  │  └─ finance_20260308182402.css
│     │  └─ wardrobe
│     │     ├─ components
│     │     │  ├─ WardrobeHeader_20260304231750.jsx
│     │     │  └─ WardrobeHeader_20260305000746.jsx
│     │     ├─ hooks
│     │     │  ├─ useWardrobeData_20260304231435.js
│     │     │  ├─ useWardrobeData_20260304234111.js
│     │     │  ├─ useWardrobeData_20260304234132.js
│     │     │  ├─ useWardrobeData_20260304234137.js
│     │     │  └─ useWardrobeData_20260304234628.js
│     │     ├─ wardrobe_20260304231435.css
│     │     ├─ wardrobe_20260305002255.css
│     │     └─ wardrobe_20260308191552.css
│     ├─ firebase_20260306193057.js
│     ├─ firebase_20260308195902.js
│     └─ styles
│        ├─ main_20260304221756.css
│        ├─ main_20260304222635.css
│        ├─ main_20260308190008.css
│        ├─ main_20260308190226.css
│        ├─ main_20260308190406.css
│        └─ main_20260308190508.css
├─ eslint.config.js
├─ index.html
├─ package-lock.json
├─ package.json
├─ public
│  ├─ dashboard.html
│  ├─ finance.html
│  ├─ gemini_echo.html   (旧入口跳转存根 → /echo)
│  ├─ home.html
│  ├─ icon-512.png
│  ├─ lifenav.js
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ vite.svg
│  └─ zpix.woff2
├─ README.md
├─ src
│  ├─ App.css
│  ├─ App.jsx
│  ├─ assets
│  │  └─ react.svg
│  ├─ components
│  │  ├─ CatBar.jsx
│  │  ├─ ConfirmModal.jsx
│  │  ├─ EditPanel.jsx
│  │  ├─ HUD.jsx
│  │  ├─ InvGrid.jsx
│  │  ├─ ManagePanel.jsx
│  │  ├─ MapCanvas.jsx
│  │  ├─ StatsModal.jsx
│  │  ├─ Toast.jsx
│  │  ├─ ZoneDetailModal.jsx
│  │  └─ ZoneNewModal.jsx
│  ├─ config.js
│  ├─ engine
│  │  └─ mapEngine.js
│  ├─ features
│  │  ├─ exploration
│  │  │  ├─ exploration.css
│  │  │  └─ index.jsx
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  └─ WordCloud.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useCharts.js
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  └─ Journal.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ CategoryModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ ReceiptModal.jsx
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
│  ├─ firebase.js
│  ├─ index.css
│  ├─ main.jsx
│  ├─ styles
│  │  └─ main.css
│  └─ utils
│     └─ photo.js
└─ vite.config.js

```
```
lifeos-react
├─ .history
│  ├─ index_20260304221756.html
│  ├─ index_20260305001050.html
│  ├─ index_20260305003214.html
│  ├─ public
│  │  ├─ manifest_20260304223503.json
│  │  ├─ manifest_20260305001015.json
│  │  ├─ manifest_20260305003315.json
│  │  ├─ sw_20260304223503.js
│  │  └─ sw_20260305001609.js
│  └─ src
│     ├─ App_20260304211642.css
│     ├─ App_20260304221756.jsx
│     ├─ App_20260304222942.jsx
│     ├─ App_20260304233332.jsx
│     ├─ App_20260304233502.jsx
│     ├─ App_20260304233511.jsx
│     ├─ App_20260304234916.jsx
│     ├─ App_20260305002310.jsx
│     ├─ App_20260305002806.css
│     ├─ App_20260308181649.jsx
│     ├─ App_20260308181821.jsx
│     ├─ App_20260308181919.jsx
│     ├─ App_20260308185638.css
│     ├─ App_20260308185708.css
│     ├─ App_20260308185733.css
│     ├─ App_20260308200127.jsx
│     ├─ App_20260308200220.jsx
│     ├─ App_20260308200235.jsx
│     ├─ App_20260308200250.jsx
│     ├─ App_20260308200312.jsx
│     ├─ App_20260308200337.jsx
│     ├─ App_20260308200609.jsx
│     ├─ App_20260308200635.jsx
│     ├─ App_20260308202811.jsx
│     ├─ App_20260308202846.jsx
│     ├─ components
│     │  ├─ ZoneNewModal_20260306193057.jsx
│     │  └─ ZoneNewModal_20260308195950.jsx
│     ├─ config_20260306193057.js
│     ├─ config_20260308195849.js
│     ├─ engine
│     │  ├─ mapEngine_20260304221756.js
│     │  ├─ mapEngine_20260305003925.js
│     │  ├─ mapEngine_20260305004112.js
│     │  └─ mapEngine_20260308195923.js
│     ├─ features
│     │  ├─ exploration
│     │  │  ├─ exploration_20260308200019.css
│     │  │  ├─ exploration_20260308205726.css
│     │  │  ├─ exploration_20260308205849.css
│     │  │  ├─ exploration_20260308211156.css
│     │  │  ├─ exploration_20260308211250.css
│     │  │  ├─ exploration_20260308211310.css
│     │  │  ├─ exploration_20260308211316.css
│     │  │  ├─ exploration_20260308211322.css
│     │  │  ├─ index_20260308200021.jsx
│     │  │  ├─ index_20260308204419.jsx
│     │  │  ├─ index_20260308205716.jsx
│     │  │  ├─ index_20260308205753.jsx
│     │  │  ├─ index_20260308205758.jsx
│     │  │  ├─ index_20260308205804.jsx
│     │  │  ├─ index_20260308205825.jsx
│     │  │  ├─ index_20260308205910.jsx
│     │  │  ├─ index_20260308210718.jsx
│     │  │  └─ index_20260308211139.jsx
│     │  ├─ finance
│     │  │  ├─ finance_20260308174732.css
│     │  │  └─ finance_20260308182402.css
│     │  └─ wardrobe
│     │     ├─ components
│     │     │  ├─ WardrobeHeader_20260304231750.jsx
│     │     │  └─ WardrobeHeader_20260305000746.jsx
│     │     ├─ hooks
│     │     │  ├─ useWardrobeData_20260304231435.js
│     │     │  ├─ useWardrobeData_20260304234111.js
│     │     │  ├─ useWardrobeData_20260304234132.js
│     │     │  ├─ useWardrobeData_20260304234137.js
│     │     │  └─ useWardrobeData_20260304234628.js
│     │     ├─ wardrobe_20260304231435.css
│     │     ├─ wardrobe_20260305002255.css
│     │     └─ wardrobe_20260308191552.css
│     ├─ firebase_20260306193057.js
│     ├─ firebase_20260308195902.js
│     └─ styles
│        ├─ main_20260304221756.css
│        ├─ main_20260304222635.css
│        ├─ main_20260308190008.css
│        ├─ main_20260308190226.css
│        ├─ main_20260308190406.css
│        └─ main_20260308190508.css
├─ eslint.config.js
├─ index.html
├─ package-lock.json
├─ package.json
├─ public
│  ├─ dashboard.html
│  ├─ finance.html
│  ├─ gemini_echo.html   (旧入口跳转存根 → /echo)
│  ├─ home.html
│  ├─ icon-512.png
│  ├─ lifenav.js
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ vite.svg
│  └─ zpix.woff2
├─ README.md
├─ src
│  ├─ App.css
│  ├─ App.jsx
│  ├─ assets
│  │  └─ react.svg
│  ├─ components
│  │  ├─ CatBar.jsx
│  │  ├─ ConfirmModal.jsx
│  │  ├─ EditPanel.jsx
│  │  ├─ HUD.jsx
│  │  ├─ InvGrid.jsx
│  │  ├─ ManagePanel.jsx
│  │  ├─ MapCanvas.jsx
│  │  ├─ StatsModal.jsx
│  │  ├─ Toast.jsx
│  │  ├─ ZoneDetailModal.jsx
│  │  └─ ZoneNewModal.jsx
│  ├─ config.js
│  ├─ engine
│  │  └─ mapEngine.js
│  ├─ features
│  │  ├─ exploration
│  │  │  ├─ exploration.css
│  │  │  └─ index.jsx
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  └─ WordCloud.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useCharts.js
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  └─ Journal.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ CategoryModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ ReceiptModal.jsx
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
│  ├─ firebase.js
│  ├─ index.css
│  ├─ main.jsx
│  ├─ styles
│  │  └─ main.css
│  └─ utils
│     └─ photo.js
└─ vite.config.js

```
```
lifeos-react
├─ .history
│  ├─ index_20260304221756.html
│  ├─ index_20260305001050.html
│  ├─ index_20260305003214.html
│  ├─ public
│  │  ├─ manifest_20260304223503.json
│  │  ├─ manifest_20260305001015.json
│  │  ├─ manifest_20260305003315.json
│  │  ├─ sw_20260304223503.js
│  │  └─ sw_20260305001609.js
│  └─ src
│     ├─ App_20260304211642.css
│     ├─ App_20260304221756.jsx
│     ├─ App_20260304222942.jsx
│     ├─ App_20260304233332.jsx
│     ├─ App_20260304233502.jsx
│     ├─ App_20260304233511.jsx
│     ├─ App_20260304234916.jsx
│     ├─ App_20260305002310.jsx
│     ├─ App_20260305002806.css
│     ├─ App_20260308181649.jsx
│     ├─ App_20260308181821.jsx
│     ├─ App_20260308181919.jsx
│     ├─ App_20260308185638.css
│     ├─ App_20260308185708.css
│     ├─ App_20260308185733.css
│     ├─ App_20260308200127.jsx
│     ├─ App_20260308200220.jsx
│     ├─ App_20260308200235.jsx
│     ├─ App_20260308200250.jsx
│     ├─ App_20260308200312.jsx
│     ├─ App_20260308200337.jsx
│     ├─ App_20260308200609.jsx
│     ├─ App_20260308200635.jsx
│     ├─ App_20260308202811.jsx
│     ├─ App_20260308202846.jsx
│     ├─ components
│     │  ├─ ZoneNewModal_20260306193057.jsx
│     │  └─ ZoneNewModal_20260308195950.jsx
│     ├─ config_20260306193057.js
│     ├─ config_20260308195849.js
│     ├─ engine
│     │  ├─ mapEngine_20260304221756.js
│     │  ├─ mapEngine_20260305003925.js
│     │  ├─ mapEngine_20260305004112.js
│     │  └─ mapEngine_20260308195923.js
│     ├─ features
│     │  ├─ exploration
│     │  │  ├─ exploration_20260308200019.css
│     │  │  ├─ exploration_20260308205726.css
│     │  │  ├─ exploration_20260308205849.css
│     │  │  ├─ exploration_20260308211156.css
│     │  │  ├─ exploration_20260308211250.css
│     │  │  ├─ exploration_20260308211310.css
│     │  │  ├─ exploration_20260308211316.css
│     │  │  ├─ exploration_20260308211322.css
│     │  │  ├─ index_20260308200021.jsx
│     │  │  ├─ index_20260308204419.jsx
│     │  │  ├─ index_20260308205716.jsx
│     │  │  ├─ index_20260308205753.jsx
│     │  │  ├─ index_20260308205758.jsx
│     │  │  ├─ index_20260308205804.jsx
│     │  │  ├─ index_20260308205825.jsx
│     │  │  ├─ index_20260308205910.jsx
│     │  │  ├─ index_20260308210718.jsx
│     │  │  └─ index_20260308211139.jsx
│     │  ├─ finance
│     │  │  ├─ finance_20260308174732.css
│     │  │  └─ finance_20260308182402.css
│     │  └─ wardrobe
│     │     ├─ components
│     │     │  ├─ WardrobeHeader_20260304231750.jsx
│     │     │  └─ WardrobeHeader_20260305000746.jsx
│     │     ├─ hooks
│     │     │  ├─ useWardrobeData_20260304231435.js
│     │     │  ├─ useWardrobeData_20260304234111.js
│     │     │  ├─ useWardrobeData_20260304234132.js
│     │     │  ├─ useWardrobeData_20260304234137.js
│     │     │  └─ useWardrobeData_20260304234628.js
│     │     ├─ wardrobe_20260304231435.css
│     │     ├─ wardrobe_20260305002255.css
│     │     └─ wardrobe_20260308191552.css
│     ├─ firebase_20260306193057.js
│     ├─ firebase_20260308195902.js
│     └─ styles
│        ├─ main_20260304221756.css
│        ├─ main_20260304222635.css
│        ├─ main_20260308190008.css
│        ├─ main_20260308190226.css
│        ├─ main_20260308190406.css
│        └─ main_20260308190508.css
├─ eslint.config.js
├─ index.html
├─ package-lock.json
├─ package.json
├─ public
│  ├─ dashboard.html
│  ├─ finance.html
│  ├─ gemini_echo.html   (旧入口跳转存根 → /echo)
│  ├─ home.html
│  ├─ icon-512.png
│  ├─ lifenav.js
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ vite.svg
│  └─ zpix.woff2
├─ README.md
├─ src
│  ├─ App.css
│  ├─ App.jsx
│  ├─ assets
│  │  └─ react.svg
│  ├─ components
│  │  ├─ CatBar.jsx
│  │  ├─ ConfirmModal.jsx
│  │  ├─ EditPanel.jsx
│  │  ├─ HUD.jsx
│  │  ├─ InvGrid.jsx
│  │  ├─ ManagePanel.jsx
│  │  ├─ MapCanvas.jsx
│  │  ├─ StatsModal.jsx
│  │  ├─ Toast.jsx
│  │  ├─ ZoneDetailModal.jsx
│  │  └─ ZoneNewModal.jsx
│  ├─ config.js
│  ├─ engine
│  │  └─ mapEngine.js
│  ├─ features
│  │  ├─ exploration
│  │  │  ├─ exploration.css
│  │  │  └─ index.jsx
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  └─ WordCloud.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useCharts.js
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  └─ Journal.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ CategoryModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ ReceiptModal.jsx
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
│  ├─ firebase.js
│  ├─ index.css
│  ├─ main.jsx
│  ├─ styles
│  │  └─ main.css
│  └─ utils
│     └─ photo.js
└─ vite.config.js

```
```
lifeos-react
├─ .history
│  ├─ index_20260304221756.html
│  ├─ index_20260305001050.html
│  ├─ index_20260305003214.html
│  ├─ public
│  │  ├─ manifest_20260304223503.json
│  │  ├─ manifest_20260305001015.json
│  │  ├─ manifest_20260305003315.json
│  │  ├─ sw_20260304223503.js
│  │  └─ sw_20260305001609.js
│  └─ src
│     ├─ App_20260304211642.css
│     ├─ App_20260304221756.jsx
│     ├─ App_20260304222942.jsx
│     ├─ App_20260304233332.jsx
│     ├─ App_20260304233502.jsx
│     ├─ App_20260304233511.jsx
│     ├─ App_20260304234916.jsx
│     ├─ App_20260305002310.jsx
│     ├─ App_20260305002806.css
│     ├─ App_20260308181649.jsx
│     ├─ App_20260308181821.jsx
│     ├─ App_20260308181919.jsx
│     ├─ App_20260308185638.css
│     ├─ App_20260308185708.css
│     ├─ App_20260308185733.css
│     ├─ App_20260308200127.jsx
│     ├─ App_20260308200220.jsx
│     ├─ App_20260308200235.jsx
│     ├─ App_20260308200250.jsx
│     ├─ App_20260308200312.jsx
│     ├─ App_20260308200337.jsx
│     ├─ App_20260308200609.jsx
│     ├─ App_20260308200635.jsx
│     ├─ App_20260308202811.jsx
│     ├─ App_20260308202846.jsx
│     ├─ components
│     │  ├─ ZoneNewModal_20260306193057.jsx
│     │  └─ ZoneNewModal_20260308195950.jsx
│     ├─ config_20260306193057.js
│     ├─ config_20260308195849.js
│     ├─ engine
│     │  ├─ mapEngine_20260304221756.js
│     │  ├─ mapEngine_20260305003925.js
│     │  ├─ mapEngine_20260305004112.js
│     │  └─ mapEngine_20260308195923.js
│     ├─ features
│     │  ├─ exploration
│     │  │  ├─ exploration_20260308200019.css
│     │  │  ├─ exploration_20260308205726.css
│     │  │  ├─ exploration_20260308205849.css
│     │  │  ├─ exploration_20260308211156.css
│     │  │  ├─ exploration_20260308211250.css
│     │  │  ├─ exploration_20260308211310.css
│     │  │  ├─ exploration_20260308211316.css
│     │  │  ├─ exploration_20260308211322.css
│     │  │  ├─ index_20260308200021.jsx
│     │  │  ├─ index_20260308204419.jsx
│     │  │  ├─ index_20260308205716.jsx
│     │  │  ├─ index_20260308205753.jsx
│     │  │  ├─ index_20260308205758.jsx
│     │  │  ├─ index_20260308205804.jsx
│     │  │  ├─ index_20260308205825.jsx
│     │  │  ├─ index_20260308205910.jsx
│     │  │  ├─ index_20260308210718.jsx
│     │  │  └─ index_20260308211139.jsx
│     │  ├─ finance
│     │  │  ├─ finance_20260308174732.css
│     │  │  └─ finance_20260308182402.css
│     │  └─ wardrobe
│     │     ├─ components
│     │     │  ├─ WardrobeHeader_20260304231750.jsx
│     │     │  └─ WardrobeHeader_20260305000746.jsx
│     │     ├─ hooks
│     │     │  ├─ useWardrobeData_20260304231435.js
│     │     │  ├─ useWardrobeData_20260304234111.js
│     │     │  ├─ useWardrobeData_20260304234132.js
│     │     │  ├─ useWardrobeData_20260304234137.js
│     │     │  └─ useWardrobeData_20260304234628.js
│     │     ├─ wardrobe_20260304231435.css
│     │     ├─ wardrobe_20260305002255.css
│     │     └─ wardrobe_20260308191552.css
│     ├─ firebase_20260306193057.js
│     ├─ firebase_20260308195902.js
│     └─ styles
│        ├─ main_20260304221756.css
│        ├─ main_20260304222635.css
│        ├─ main_20260308190008.css
│        ├─ main_20260308190226.css
│        ├─ main_20260308190406.css
│        └─ main_20260308190508.css
├─ eslint.config.js
├─ index.html
├─ package-lock.json
├─ package.json
├─ public
│  ├─ dashboard.html
│  ├─ finance.html
│  ├─ gemini_echo.html   (旧入口跳转存根 → /echo)
│  ├─ home.html
│  ├─ icon-512.png
│  ├─ lifenav.js
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ vite.svg
│  └─ zpix.woff2
├─ README.md
├─ src
│  ├─ App.css
│  ├─ App.jsx
│  ├─ assets
│  │  └─ react.svg
│  ├─ components
│  │  ├─ CatBar.jsx
│  │  ├─ ConfirmModal.jsx
│  │  ├─ EditPanel.jsx
│  │  ├─ HUD.jsx
│  │  ├─ InvGrid.jsx
│  │  ├─ ManagePanel.jsx
│  │  ├─ MapCanvas.jsx
│  │  ├─ StatsModal.jsx
│  │  ├─ Toast.jsx
│  │  ├─ ZoneDetailModal.jsx
│  │  └─ ZoneNewModal.jsx
│  ├─ config.js
│  ├─ engine
│  │  └─ mapEngine.js
│  ├─ features
│  │  ├─ exploration
│  │  │  ├─ exploration.css
│  │  │  └─ index.jsx
│  │  ├─ finance
│  │  │  ├─ components
│  │  │  │  ├─ Heatmap.jsx
│  │  │  │  ├─ KpiHud.jsx
│  │  │  │  ├─ RankingList.jsx
│  │  │  │  ├─ Sidebar.jsx
│  │  │  │  ├─ TimePills.jsx
│  │  │  │  ├─ Toast.jsx
│  │  │  │  └─ WordCloud.jsx
│  │  │  ├─ finance.css
│  │  │  ├─ hooks
│  │  │  │  ├─ useCharts.js
│  │  │  │  ├─ useClearData.js
│  │  │  │  ├─ useFinanceData.js
│  │  │  │  └─ useWxParser.js
│  │  │  ├─ index.jsx
│  │  │  ├─ pages
│  │  │  │  ├─ Assets.jsx
│  │  │  │  ├─ Dashboard.jsx
│  │  │  │  ├─ Details.jsx
│  │  │  │  └─ Journal.jsx
│  │  │  ├─ panels
│  │  │  │  ├─ CategoryModal.jsx
│  │  │  │  ├─ EditModal.jsx
│  │  │  │  ├─ ExportModal.jsx
│  │  │  │  ├─ QuickPanel.jsx
│  │  │  │  ├─ ReceiptModal.jsx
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
│  ├─ firebase.js
│  ├─ index.css
│  ├─ main.jsx
│  ├─ styles
│  │  └─ main.css
│  └─ utils
│     └─ photo.js
└─ vite.config.js

```

---

## 对话存档（Gemini Echo）模块

原 `public/gemini_echo.html`（单文件 HTML 应用，约 3.1k 行）已完整迁入 React：
路由 `/echo`，主页入口直接 `navigate('/echo')`，与衣橱 / 理财同构。
`public/gemini_echo.html` 现在只是一个跳转存根（`location.replace('/echo')`），可随时删除。

### 目录结构

```
src/features/echo/
├─ index.jsx                     // 壳：主题 / 搜索状态机 / 导出 / 拖拽导入 / 快捷键
├─ echo.css                      // 原 <style> 全量迁移，所有规则挂在 .echo-root 下
├─ constants.js                  // CONFIG（滚动 / 图片 / 防抖 / 搜索参数 + 集合常量）
├─ db.js                         // EchoDB：本模块 Firestore / Storage 读写的唯一入口
├─ hooks/
│  └─ useEchoData.js             // 会话/分组状态、懒加载 turns、导入、排序、图片增删
├─ components/
│  ├─ EchoHeader.jsx             // 顶部栏：侧栏 / 搜索 / 导出 / 滚动 / 导入 / 同步徽章 / 主题
│  ├─ SearchBar.jsx              // 搜索栏：防抖输入、当前/全部切换、上一个/下一个
│  ├─ SessionSidebar.jsx         // 分组 + 会话条目 + 双击重命名 + 拖拽排序/入组
│  ├─ ChatView.jsx               // @tanstack/react-virtual 虚拟滚动 + 搜索结果 + 高亮定位
│  ├─ SessionsHome.jsx           // 会话主页：按分组多列展示会话名（条数 + hover 下划线）
│  ├─ SystemInstructionPanel.jsx // System Prompt 面板（800ms 防抖写回）
│  ├─ MessageBubble.jsx          // 角色行 + Thoughts 折叠 + Markdown + 附图 + Translate
│  ├─ ImageLightbox.jsx  ExportMenu.jsx  SyncBadge.jsx  Toast.jsx
└─ utils/
   ├─ parser.js                  // 纯函数：Gemini JSON → Turn[]（1:1 迁移）
   ├─ exportText.js              // Markdown / TXT / 全部用户消息（纯字符串）
   ├─ exportHtml.js              // 离线归档 HTML（预渲染 Markdown + 极小查看器脚本）
   ├─ backup.js                  // 整库备份 ZIP（manifest.json + sessions/<会话名>.json）
   ├─ searchIndex.js             // 搜索文本缓存（WeakMap 按 turns 身份缓存小写全文）
   ├─ markdown.js                // marked 封装 + 搜索高亮（HTML 字符串级 / 纯文本片段级）
   ├─ format.js                  // ID / 文件名 / 时间 / 下载 / 会话信息行
   └─ image.js                   // 两级 WebP 压缩
```

### 数据契约（迁移期间冻结，与旧版完全一致）

- **Firestore `notes` 集合**（用 `domain` / `type` 与其它模块隔离）：
  - `domain = 'explore'`
  - `type = 'gemini_echo_session'`：会话元数据（名称、System Prompt、模型名、排序、分组、turns 存放路径、首尾消息时间、turnCount）
  - `type = 'gemini_echo_group'`：分组（名称、排序、折叠状态）
- **Storage**：
  - `sessions/{sessionId}.json` —— 对话正文（已剥离 base64 预览）
  - `attachments/{sessionId}_{imgId}.webp` —— 图片
- 会话正文**懒加载**：列表只拉元数据，切到会话时再用 `getBytes` 取 turns JSON。
- 衣橱的“搭配笔记”订阅会在客户端过滤掉 `domain = 'explore'` 且 `type` 以
  `gemini_echo` 开头的文档，避免对话存档的会话/分组出现在衣橱笔记里
  （这是旧版就存在的数据污染），同时不误伤没有 `module` 字段的历史笔记。

### 整库备份（ZIP）

头部「备份」按钮会逐个读取每个会话在 Storage 里的 `sessions/<id>.json` 原文，再打包成一个 ZIP 下载：

```
Gemini-Echo-Backup-YYYY-MM-DD.zip
├─ manifest.json              // 会话元数据 + 分组 + turnsFile 指针 + exportedAt
└─ sessions/
   ├─ 会话名.json             // 与懒加载时读取的文件字节一致
   ├─ 会话名 (2).json         // 同名会话自动加 (2)/(3)
   └─ ...
```

- 文件名**按会话名生成**（便于人工辨认），同一批备份里重名会自动加 ` (2)`、` (3)`；`manifest.json` 里仍保留会话 id，恢复时以 id 为准。
- 选择 ZIP 而非“文件夹”：浏览器没有通用的目录写入能力（File System Access API 仅 Chromium 系可用且需额外授权），ZIP 在所有浏览器都能一键下载；解压后即为上述目录结构。
- 备份内容是**文字内容 + 图片 URL 引用**（turns JSON 本就只存 `photoUrl/photoStoragePath`，不内嵌图片二进制）。如果以后需要把图片也打进包里，可再增加“包含图片”的可选项。
- 某个会话正文读取失败时不会中断整个备份：该会话会在 manifest 里 `turnsFile: null`，并用 Toast 提示跳过了哪些会话。
- 当前只实现“导出备份”；`manifest.json` 的结构已为后续“从备份恢复”预留（`sessions[]` 内含 id/名称/分组/排序/时间等）。

### 集合约定（与 Firebase 宪法一致）

`Firebase开发文档` 明确规定只允许 7 个顶级集合、禁止新建集合，因此对话存档**不新建** `echo_sessions`/`echo_groups`，继续使用 `notes`：

- 会话：`domain = 'explore'` + `type = 'gemini_echo_session'`
- 分组：`domain = 'explore'` + `type = 'gemini_echo_group'`
- 衣橱的“搭配笔记”订阅在客户端排除这两类文档，保证两个模块互不污染。

### 性能优化（本轮）

- **System Prompt 输入**：只更新组件内部 state + 一个 ref（`onDraft`），800ms 防抖 / 失焦 / 卸载时才写本地与云端；不再每敲一个字重建整个 sessions 数组并连带重渲染侧栏、主页。
- **搜索索引**：`utils/searchIndex.js` 用 `WeakMap` 按 turns 数组身份缓存每条消息的小写全文；会话内/全局搜索只做 `includes`，不再每次查询重复拼接字符串。
- **全局搜索上限**：最多展示 300 条命中（`ECHO_CONFIG.SEARCH.MAX_GLOBAL_RESULTS`），超出会提示截断，避免结果页 DOM 过大。
- **组件 memo**：`ChatView` / `SessionSidebar` / `SessionsHome`；搜索输入、Toast、主题切换等不再连带重渲染整棵列表。
- **长列表**：侧栏会话项与主页会话名启用 `content-visibility: auto`，屏外条目跳过布局与绘制。
- **未做完整窗口化**：侧栏/主页的分组动画与拖拽在窗口化下会显著复杂化；当前规模用 memo + `content-visibility` 已足够，若单库达到上千条再上 `@tanstack/react-virtual`。

### 与旧 HTML 版的实现差异

| 项目 | 旧版 | 现版 |
|---|---|---|
| 进入页面 / 打开会话 | 自动打开第一个会话并加载正文 | 先展示“会话主页”（按分组多列列出会话名，PC 3 列 / 窄屏 1 列；分组色点 + 弱化的纯文本条数 + 数字前缀着色 + hover 下划线；可拖动排序、拖到组名换组），点击才加载；头部为汉堡（侧栏）+ 房子（主页） |
| 分组排序 | 无（分组只能按创建顺序） | 侧栏中**折叠后的分组头可直接拖动排序**（写回 `sortOrder`）；展开状态仍用于点击折叠与接收会话拖入 |
| 虚拟滚动 | 自研 VirtualScroller（232 行，含高度测量/偏移缓存/抖动修复） | `@tanstack/react-virtual`（finance Details 已在用） |
| Markdown | `marked` 走 jsDelivr CDN（未锁版本） | `marked@^18` npm 依赖 |
| Firebase | 页面内 `initializeApp` + CDN SDK 12.9.0 | 复用 `src/lib/firebase.js` 单实例（npm 12.10.x） |
| 会话内搜索 | 关闭虚拟滚动、全量渲染后用 TreeWalker 遍历 DOM | 保持虚拟滚动：按 `turns` 数据定位命中的消息，直接滚到该条并高亮（`activeTurnIndex`） |
| 全局搜索 | 只搜已加载 turns 的会话，静默跳过其余 | 同左，但会提示“还有 N 个会话未打开，未参与搜索” |
| 搜索高亮 | 直接改写真实 DOM（TreeWalker 包 span/mark） | 在脱离 React 的 HTML 字符串里包 `<mark>`，再只切 `current` 类 |
| 主题 | `body.dark-mode`（全局影响） | `.echo-root.echo-dark`（作用域隔离） |
| 样式 | 全局 `.header/.btn/.file-item` 等 | 全部加 `.echo-root` 前缀，变量 `--echo-*`，动画 `echo*` |
| HTML 导出 | `document.documentElement.outerHTML` 整页快照 + 注入数据 | 只归档**当前打开的会话**，模板预渲染 Markdown，离线可双击打开（图片为云端 URL 时仍需联网）；文件名 `会话名-日期.html` |
| 用户消息导出 | 只处理已加载 turns 的会话 | 只导出**当前打开会话**的用户消息，不再跨会话汇总，也不再输出“未加载会话”提示 |
| 导出入口 | 头部图标按钮（位于滚动按钮之间） | 与“导入”同款的胶囊按钮，位于“导入”右侧；未打开会话时提示先打开 |
| 整库备份 | 无 | 头部「备份」按钮：读取每个会话的 `sessions/<id>.json` 原文，打包 ZIP（`manifest.json` + `sessions/`），见上文 |
| 图片插入 | 有 DB 走 Storage，无 DB 退回 base64 | 统一走 Storage（上传失败自动回滚 + Toast）；不再保留 base64 兜底 |
| 回主页 | 头部内嵌 `<a href="/">` 图标 | 页面级 `NavButton`（top 64px），与衣橱 / 理财一致 |
| PWA | 依赖运行时缓存，入口是独立 HTML | SPA 路由，`/echo` 已加入 `sw.js` 预缓存（`lifeos-v3`） |

### 有意保留的旧行为

- 单击会话有 250ms 延迟（用于区分双击重命名）；
- 分组折叠状态、排序、分组归属都会写回 Firestore；
- 分组头在**折叠后**可直接拖动排序（展开状态保持点击折叠 / 接收会话拖入）；
- System Prompt 输入 800ms 防抖后保存，成功时 textarea 闪一次绿框；
- 图片插入为“本地预览 → WebP 压缩上传 → 重传 turns JSON”，失败自动回滚；
- Esc 关灯箱/关搜索、`Ctrl/Cmd+F` 开搜索、`Home/End` 回到顶部/底部；
- 删除当前会话后回到会话主页（不会自动打开下一个）；
- 导入无法识别结构时，错误提示会列出 JSON 的顶层字段，便于确认 Gemini 导出格式是否变化。
