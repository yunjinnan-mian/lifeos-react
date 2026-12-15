import SyncBadge from './SyncBadge.jsx';

export default function EchoHeader({
    title,
    dark,
    sync,
    onGoHome,
    onToggleSidebar,
    onToggleSearch,
    onToggleExport,
    onScrollTop,
    onScrollBottom,
    onImport,
    onBackup,
    onToggleTheme,
}) {
    return (
        <div className="header">
            <div className="header-left">
                <button className="btn" type="button" onClick={onToggleSidebar} title="会话列表">
                    <svg viewBox="0 0 24 24"><path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z" /></svg>
                </button>
                <button className="btn" type="button" onClick={onGoHome} title="会话主页">
                    <svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" /></svg>
                </button>
                <h3 className="header-title">{title}</h3>
            </div>

            <div className="controls">
                <button className="btn" type="button" onClick={onToggleSearch} title="搜索">
                    <svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
                </button>
                <button className="btn scroll-nav-btn" type="button" onClick={onScrollTop} title="回到顶部">
                    <svg viewBox="0 0 24 24"><path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z" /></svg>
                </button>
                <button className="btn scroll-nav-btn" type="button" onClick={onScrollBottom} title="跳到底部">
                    <svg viewBox="0 0 24 24"><path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z" /></svg>
                </button>
                <button className="upload-btn" type="button" onClick={onImport}>导入</button>
                <button
                    className="upload-btn"
                    type="button"
                    title="导出当前会话"
                    onClick={(e) => { e.stopPropagation(); onToggleExport(); }}
                >
                    导出
                </button>
                <button
                    className="upload-btn"
                    type="button"
                    title="备份全部会话（ZIP）"
                    onClick={onBackup}
                >
                    备份
                </button>
                <SyncBadge sync={sync} />
                <button className="btn" type="button" onClick={onToggleTheme} title="切换模式">
                    {dark ? (
                        <svg viewBox="0 0 24 24"><path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0 .39-.39.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z" /></svg>
                    ) : (
                        <svg viewBox="0 0 24 24"><path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z" /></svg>
                    )}
                </button>
            </div>
        </div>
    );
}
