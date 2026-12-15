export default function ExportMenu({ open, onExport }) {
    if (!open) return null;
    return (
        <div className="export-menu show">
            <div className="export-item" onClick={() => onExport('html')} role="presentation">📄 导出 HTML</div>
            <div className="export-item" onClick={() => onExport('markdown')} role="presentation">📝 导出 Markdown</div>
            <div className="export-item" onClick={() => onExport('txt')} role="presentation">📋 导出 TXT</div>
            <div className="export-item" onClick={() => onExport('user-md')} role="presentation">💬 导出用户消息</div>
        </div>
    );
}
