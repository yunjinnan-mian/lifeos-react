export default function SearchBar({
    open,
    inputRef,
    value,
    count,
    index,
    scope,
    onChange,
    onToggleScope,
    onPrev,
    onNext,
    onClose,
    onSubmit,
}) {
    if (!open) return null;

    const info = count > 0 ? `${Math.min(index + 1, count)}/${count}` : '0/0';

    return (
        <div className="search-bar open">
            <input
                ref={inputRef}
                type="text"
                className="search-input"
                placeholder="查找..."
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') onSubmit(); }}
            />
            <span className="search-info">{info}</span>
            <button
                type="button"
                className={`search-scope-btn${scope === 'all' ? ' global' : ''}`}
                onClick={onToggleScope}
                title="切换搜索范围"
            >
                {scope === 'all' ? '全部' : '当前'}
            </button>
            <button className="btn" type="button" onClick={onPrev} title="上一个">
                <svg viewBox="0 0 24 24"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" transform="rotate(90 12 12)" /></svg>
            </button>
            <button className="btn" type="button" onClick={onNext} title="下一个">
                <svg viewBox="0 0 24 24"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" transform="rotate(-90 12 12)" /></svg>
            </button>
            <button className="btn" type="button" onClick={onClose} style={{ color: 'var(--echo-text-secondary)' }}>✕</button>
        </div>
    );
}

