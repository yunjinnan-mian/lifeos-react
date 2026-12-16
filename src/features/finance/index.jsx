// ============================================================
// Finance Pro — 入口文件
// ============================================================

import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import './finance.css';

// ── Hooks ─────────────────────────────────────────────────
import { useFinanceData }  from './hooks/useFinanceData';
import { useClearData }    from './hooks/useClearData';

// ── Toast - 独立 Context ─────────────────────────────────
import { ToastProvider, useToast } from './components/ToastProvider';
import Toast     from './components/Toast';

// ── Layout ───────────────────────────────────────────────
import Sidebar   from './components/Sidebar';

// ── Pages ────────────────────────────────────────────────
import Dashboard from './pages/Dashboard';
import Journal   from './pages/Journal';
import Details   from './pages/Details';
import Notes     from './pages/Notes';
import Assets     from './pages/Assets';
import Settings   from './pages/Settings';
import FifoCenter from './pages/FifoCenter';

// ── Panels / Modals ──────────────────────────────────────
import QuickPanel          from './panels/QuickPanel';
import ExportModal         from './panels/ExportModal';
import SubscriptionModal   from './panels/SubscriptionModal';

// ════════════════════════════════════════════════════════════
// Context (仅数据，不含 toast)
// ════════════════════════════════════════════════════════════
export const FinanceContext = createContext(null);

export function useFinance() {
    const ctx = useContext(FinanceContext);
    if (!ctx) throw new Error('useFinance must be used within FinancePage');
    return ctx;
}

// ════════════════════════════════════════════════════════════
// 内部组件：在 ToastProvider 之内使用 useToast
// ════════════════════════════════════════════════════════════
function FinanceApp() {
    const { toast, showToast } = useToast();
    const financeHook = useFinanceData(showToast);
    const { loadFromFirebase, checkSubs, archiveMode, archiveMeta } = financeHook;

    // 允许 ?page=details 深链（也方便浏览器自测/收藏某一页）
    const [activePage, setActivePage] = useState(() => {
        try {
            const fromQuery = new URLSearchParams(window.location.search).get('page');
            const fromHash = window.location.hash.replace('#', '');
            const page = fromQuery || fromHash;
            const allowed = archiveMode
                ? ['notes', 'assets', 'dashboard', 'fifo', 'details']
                : ['notes', 'assets', 'dashboard', 'journal', 'fifo', 'details', 'settings'];
            return allowed.includes(page) ? page : 'dashboard';
        } catch {
            return 'dashboard';
        }
    });

    // ── 侧边栏折叠状态 ────────────────────────────────────
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    // ── 全局 ESC 快捷键：只在“没有正在操作的对象”时折叠/展开侧栏 ─────
    // 之前无条件响应 Esc：用户在筛选下拉、搜索框里按 Esc 想关闭浮层，
    // 结果侧栏先收起来，像是“按了没反应/反应错对象”。
    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                setIsSidebarCollapsed(prev => !prev);
                return;
            }
            if (e.key === 'Escape') {
                const ae = document.activeElement;
                const isTyping = ae && (
                    ae.tagName === 'INPUT' ||
                    ae.tagName === 'TEXTAREA' ||
                    ae.tagName === 'SELECT' ||
                    ae.isContentEditable
                );
                if (isTyping || document.querySelector('.fd-portal') || document.querySelector('dialog[open]')) return;
                setIsSidebarCollapsed(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);


    // ── 弹窗状态 ──────────────────────────────────────────
    const [exportOpen,   setExportOpen]   = useState(false);
    const [subModalOpen, setSubModalOpen] = useState(false);
    const closeExport = useCallback(() => setExportOpen(false), []);
    const closeSub    = useCallback(() => setSubModalOpen(false), []);

    // ── 数据层（注入 showToast，不再在 hook 内管理 toast）───
    // useFinanceData 已在 archiveMode 下直接从内嵌 JSON 初始化，无需再请求云端。

    // ── 清空数据 ──────────────────────────────────────────
    const clearData = useClearData({ showToast });

    // ── 初始化加载 ────────────────────────────────────────
    useEffect(() => {
        if (archiveMode) {
            showToast(`📦 已加载 ${archiveMeta?.year || ''} 封存副本（只读）`);
            return;
        }
        showToast('☁️ 正在从云端加载数据...');
        loadFromFirebase()
            .then(() => { checkSubs(); showToast('✅ 数据加载完成'); })
            .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── 仪表盘 → 明细：带筛选的一次性请求 ─────────────────
    // 排行榜默认在总览页就地展开；只有点「在账单明细中查看全部」才跳转，
    // 这里把「分类 + 月份」作为初始筛选传过去（此前 catId 被丢弃，功能坏了）。
    const [detailsFilter, setDetailsFilter] = useState(null);

    const handleJumpToCategory = useCallback((catId, month, type) => {
        setDetailsFilter(catId ? { cat2: catId, month, type } : null);
        setActivePage('details');
    }, []);

    // 从侧栏进入明细页时清掉上一次的筛选请求，避免"旧筛选"莫名其妙生效
    const handleNav = useCallback((page) => {
        if (page !== 'details') setDetailsFilter(null);
        setActivePage(page);
    }, []);
    // ── Journal 需要打开订阅弹窗 ─────────────────────────
    const handleOpenSub = useCallback(() => setSubModalOpen(true), []);

    // ── 稳定引用函数 ──────────────────────────────────
    const openSubModal    = useCallback(() => setSubModalOpen(true), []);
    const openExportModal = useCallback(() => setExportOpen(true), []);
    const handleToggleCollapse = useCallback(() => setIsSidebarCollapsed(v => !v), []);

    const contextValue = useMemo(() => ({
        ...financeHook,
        showToast,
        activePage,
        setActivePage,
        openSubModal,
        openExportModal,
    }), [financeHook, showToast, activePage, setActivePage, openSubModal, openExportModal]);

    return (
        <FinanceContext.Provider value={contextValue}>
            <div className="finance-root">

                {/* ── 侧边栏 ──────────────────────────── */}
                <Sidebar
                    activePage={activePage}
                    onNav={handleNav}
                    onOpenExportModal={openExportModal}
                    onClearData={clearData}
                    isCollapsed={isSidebarCollapsed}
                    onToggleCollapse={handleToggleCollapse}
                    archiveMode={archiveMode}
                    archiveYear={archiveMeta?.year}
                />

                {/* ── 主内容区 ────────────────────────── */}
                <div className="main">
                    {activePage === 'notes'     && <Notes />}
                    {activePage === 'assets'    && <Assets />}
                    {activePage === 'dashboard' && (
                        <Dashboard onJumpToCategory={handleJumpToCategory} />
                    )}
                    {activePage === 'journal' && !archiveMode && (
                        <Journal onOpenSub={handleOpenSub} />
                    )}
                    {activePage === 'details' && <Details initialFilter={detailsFilter} />}
                    {activePage === 'settings' && !archiveMode && <Settings />}
                    {activePage === 'fifo' && <FifoCenter />}
                </div>

                {/* ── 浮动快速记账（封存副本不提供写入）──── */}
                {!archiveMode && <QuickPanel />}

                {/* ── 弹窗层 ──────────────────────────── */}
                {!archiveMode && (
                    <ExportModal
                        open={exportOpen}
                        onClose={closeExport}
                    />
                )}
                {!archiveMode && (
                    <SubscriptionModal
                        open={subModalOpen}
                        onClose={closeSub}
                    />
                )}

                {/* ── 封存标识 ────────────────────────── */}
                {archiveMode && (
                    <div className="archive-watermark" title="只读封存副本：修改不会保存">
                        <i className="ri-archive-line" /> {archiveMeta?.year} 封存 · 只读
                    </div>
                )}

                {/* ── Toast ───────────────────────────── */}
                <Toast visible={toast.visible} msg={toast.msg} type={toast.type} />
            </div>
        </FinanceContext.Provider>
    );
}

// ════════════════════════════════════════════════════════════
// 导出组件（包裹 ToastProvider）
// ════════════════════════════════════════════════════════════
export default function FinancePage() {
    return (
        <ToastProvider>
            <FinanceApp />
        </ToastProvider>
    );
}
