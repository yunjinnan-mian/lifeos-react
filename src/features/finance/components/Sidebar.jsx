// ============================================================
// Finance Pro — Sidebar 侧边栏
// ============================================================

import { useState, memo } from 'react';
import { FinanceContext } from '../index';

const NAV_ITEMS = [
    { id: 'notes',     icon: 'ri-sticky-note-line',  label: '备忘录' },
    { id: 'assets',    icon: 'ri-bank-line',          label: '资产快照' },
    { id: 'dashboard', icon: 'ri-dashboard-line',    label: '总览透视' },
    { id: 'journal',   icon: 'ri-file-add-line',     label: '记账工作台',  section: '核心功能' },
    { id: 'fifo',      icon: 'ri-bar-chart-grouped-line', label: 'FIFO' },
    { id: 'details',   icon: 'ri-file-list-3-line',  label: '账单明细',   section: '数据管理' },
];

const PAGE_TITLES = {
    notes:     '备忘录',
    assets:    '资产快照',
    dashboard: '总览透视',
    journal:   '记账工作台',
    details:   '账单明细',
    settings:  '系统设置',
    fifo:      'FIFO 成本',
};

function Sidebar({ activePage, onNav, onOpenExportModal, onClearData, isCollapsed, onToggleCollapse, archiveMode = false, archiveYear }) {
    const [mobileOpen, setMobileOpen] = useState(false);

    const toggleSidebar = () => {
        const isMobile = window.innerWidth <= 768;
        if (isMobile) {
            setMobileOpen(v => !v);
        } else {
            onToggleCollapse?.();
        }
    };

    const closeMobile = () => setMobileOpen(false);

    const handleNav = (pageId) => {
        onNav(pageId);
        closeMobile();
    };

    // 计算 sidebar className
    const sidebarCls = [
        'sidebar',
        isCollapsed ? 'collapsed' : '',
        mobileOpen ? 'open' : '',
    ].filter(Boolean).join(' ');

    return (
        <>
            {/* 手机端顶部栏 */}
            <div className="mobile-topbar" id="mobile-topbar">
                <button className="mobile-hamburger" onClick={toggleSidebar} aria-label="打开菜单">
                    <i className="ri-menu-line" />
                </button>
                <span className="mobile-topbar-title">
                    {PAGE_TITLES[activePage] || 'Finance Pro'}
                </span>
                <span style={{ fontFamily:'var(--font-pixel)', fontSize:11, color:'rgba(196,168,130,0.5)', letterSpacing:1 }}>
                    FINANCE
                </span>
            </div>

            {/* 手机端遮罩 */}
            {mobileOpen && (
                <div id="sidebar-overlay" className="active" onClick={closeMobile} />
            )}

            {/* 侧边栏主体 */}
            <div className={sidebarCls} id="sidebar">
                <div className="logo">
                    <span><i className="ri-wallet-3-fill" /> Finance Pro</span>
                </div>
                {archiveMode && (
                    <div className="sidebar-archive-badge">
                        <i className="ri-archive-line" /> {archiveYear || ''} 封存 · 只读
                    </div>
                )}

                {/* 主导航（封存副本不显示会写库的页面） */}
                {renderNavItems(
                    archiveMode ? NAV_ITEMS.filter(i => i.id !== 'journal') : NAV_ITEMS,
                    activePage,
                    handleNav
                )}

                {/* 底部工具区 */}
                <div style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
                    {!archiveMode && (
                        <button
                            className={`nav-item${activePage === 'settings' ? ' active' : ''}`}
                            onClick={() => handleNav('settings')}
                        >
                            <i className="ri-settings-3-line" /><span>系统设置</span>
                        </button>
                    )}
                    {!archiveMode && (
                        <button className="nav-item" onClick={() => { onOpenExportModal?.(); closeMobile(); }}>
                            <i className="ri-archive-line" /><span>年终封存</span>
                        </button>
                    )}
                    {!archiveMode && (
                        <button
                            className="nav-item"
                            style={{ color: 'var(--c-survive)' }}
                            onClick={() => { onClearData?.(); closeMobile(); }}
                        >
                            <i className="ri-delete-bin-line" /><span>清空数据</span>
                        </button>
                    )}
                </div>
            </div>
        </>
    );
}

export default memo(Sidebar);

// ── 渲染带分组标签的导航项 ─────────────────────────────────
function renderNavItems(items, activePage, onNav) {
    const result = [];
    let lastSection = null;

    items.forEach(item => {
        if (item.section && item.section !== lastSection) {
            lastSection = item.section;
            result.push(
                <div key={`section-${item.section}`} className="section-label">
                    {item.section}
                </div>
            );
        }
        result.push(
            <button
                key={item.id}
                className={`nav-item${activePage === item.id ? ' active' : ''}`}
                onClick={() => onNav(item.id)}
            >
                <i className={item.icon} />
                <span>{item.label}</span>
            </button>
        );
    });

    return result;
}
