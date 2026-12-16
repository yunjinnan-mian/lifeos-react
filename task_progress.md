# 性能优化任务清单

## 已完成

- [x] 分析账单明细页面卡顿原因
- [x] 安装 `@tanstack/react-virtual` 虚拟滚动库
- [x] **Details.jsx**: 实现虚拟滚动，DOM 节点量从「几百行」→「可视区域 ~30 行」
- [x] **Details.jsx**: 搜索输入 120ms 防抖，避免每次按键触发筛选计算
- [x] **Details.jsx**: TxRow 组件包裹 `React.memo`，消除无条件重渲染
- [x] **index.jsx**: Toast 状态分离到独立 `ToastProvider` Context，避免 toast 变化级联刷新全局
- [x] **useFinanceData.js**: 移除内部 toast 管理，改为从外部注入 `showToast`
- [x] **finance.css**: 新增虚拟表格布局 CSS (`.virt-table-*`)
- [x] **finance.css**: 保留原 `.table` 样式兼容性（虚拟表格不依赖 `<table>`）
- [x] **Sidebar CSS 动画优化**: `width` → `transform translateX`，GPU 硬件加速
- [x] 验证编译无报错

## 验证方法

```bash
cd lifeos-react && npx vite build
# 输出：✓ built in 3.97s，125 modules transformed，无报错
```

## 年终封存 v2（单文件整工具归档）

- [x] `scripts/build-archive-template.mjs`：构建时生成 `public/finance-archive-template.html`（整包 JS/CSS/Tailwind/RemixIcon 内联）
- [x] `src/features/finance/archive/archiveMode.js`：读取内嵌 JSON，正常页面返回 null
- [x] `main.jsx` / `App.jsx`：file:// 打开封存页时跳过 Router，直接渲染 Finance
- [x] `useFinanceData.js`：封存模式从内嵌数据初始化，所有 Firestore 写入被拦截
- [x] `ExportModal.jsx`：选择年份 → 注入数据 → 下载只读 HTML（含资产快照 / FIFO 预算）
- [x] `Sidebar` / `index.jsx`：封存页隐藏记账、系统设置、清空、快速记账，显示只读标识
- [x] `npm run build` 前自动重建模板
- [x] 用 1953 笔真实数据端到端验证：总览 / 明细 / FIFO / 资产 / 备忘录均可用，0 个 Firestore 请求，0 个运行时错误


## 按年懒加载 + 全量封存（v3）

- [x] `config/finance_years` 年份索引；首次升级全量扫描一次建索引，之后只按年查询
- [x] `useFinanceData`：启动只加载当前年（索引里没有当前年时回退最新年），`loadYear / loadYears / loadAllYears`
- [x] 年份查询使用 `date >= YYYY-01-01 && date < (YYYY+1)-01-01`，不新增每条交易的 year 字段
- [x] 新增交易/导入/改日期时自动扩展年份索引；清空数据时一并删除索引
- [x] Dashboard 年份胶囊：点未加载年份时按年拉取后再切月
- [x] Details：初始月份筛选 / 本月 / 上月 / 今年自动补加载；「全部日期」显式加载全部年份
- [x] FIFO：年份下拉使用全局索引，切年时按年加载；归档预算支持 `budgetsByYear`
- [x] Assets：按快照涉及年份补加载，跨年平账对比不再只用当前年
- [x] Journal：导入前先补全全部年份，跨年导入去重不会漏掉未加载年份
- [x] ExportModal：一次性读取云端全部交易 + 资产快照 + 各年 FIFO 预算，生成一个完整只读 HTML
- [x] 验证：临时 2027 测试交易 → 年份胶囊切换 / FIFO 切年 / 完整封存（1954 笔）全部通过；测试数据已删除，索引恢复为 2026
- [x] `predev` 检查模板新旧，源码改动后 dev 导出不会用旧模板
