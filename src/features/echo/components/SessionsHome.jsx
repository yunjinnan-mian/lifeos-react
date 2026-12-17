import { memo, useRef, useState } from 'react';

// 分组色板：通过 CSS 变量引用，浅色/深色模式各有一套（见 echo.css）
const GROUP_COLOR_COUNT = 7;

function colorIndexOf(value) {
    const str = String(value || '');
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
        hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return hash % GROUP_COLOR_COUNT;
}

function colorVarFor(key) {
    return `var(--echo-group-${colorIndexOf(key)})`;
}

function SessionsHome({
    sessions,
    groups,
    onSelect,
    onMoveSession,
    onAssignGroup,
    onInternalDragChange,
}) {
    const [draggingId, setDraggingId] = useState(null);
    const [dragOver, setDragOver] = useState(null); // { id, pos: 'above' | 'below' }
    const [dragOverGroup, setDragOverGroup] = useState(null);
    const dragPayloadRef = useRef(null);

    const resetDrag = () => {
        dragPayloadRef.current = null;
        setDraggingId(null);
        setDragOver(null);
        setDragOverGroup(null);
        onInternalDragChange?.(false);
    };

    const groupsSorted = [...groups].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const kindOf = (group) => (group?.kind === 'folder' ? 'folder' : 'group');
    const folders = groupsSorted.filter((g) => kindOf(g) === 'folder');
    const topGroups = groupsSorted.filter((g) => kindOf(g) === 'group' && !g.parentId);
    const groupsInFolder = (folderId) => groupsSorted.filter(
        (g) => kindOf(g) === 'group' && g.parentId === folderId
    );

    const buckets = new Map(
        groupsSorted.filter((g) => kindOf(g) === 'group').map((g) => [g.id, []])
    );
    const ungrouped = [];

    sessions.forEach((s) => {
        if (s.groupId && buckets.has(s.groupId)) buckets.get(s.groupId).push(s);
        else ungrouped.push(s);
    });

    const renderItem = (session, color) => {
        const numMatch = /^(\d+)([\s\S]*)$/.exec(session.name || '');
        const dragClass = dragOver?.id === session.id ? ` drag-${dragOver.pos}` : '';

        return (
            <button
                key={session.id}
                type="button"
                className={`sessions-home-item${draggingId === session.id ? ' dragging' : ''}${dragClass}`}
                style={{ '--sessions-group-color': color }}
                draggable
                title={`${session.name}（可拖动排序）`}
                onClick={() => onSelect(session.id)}
                onDragStart={(e) => {
                    const payload = { type: 'session', id: session.id };
                    dragPayloadRef.current = payload;
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                    setDraggingId(session.id);
                    onInternalDragChange?.(true);
                }}
                onDragEnd={resetDrag}
                onDragOver={(e) => {
                    if (!dragPayloadRef.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverGroup(null);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                    setDragOver((prev) =>
                        prev && prev.id === session.id && prev.pos === pos ? prev : { id: session.id, pos }
                    );
                }}
                onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const payload = dragPayloadRef.current;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const insertAfter = e.clientY >= rect.top + rect.height / 2;
                    resetDrag();
                    if (!payload || payload.id === session.id) return;
                    onMoveSession(payload.id, session.id, insertAfter, session.groupId ?? null);
                }}
            >
                {numMatch ? (
                    <>
                        <span className="sessions-home-num">{numMatch[1]}</span>
                        {numMatch[2]}
                    </>
                ) : (
                    session.name
                )}
            </button>
        );
    };

    const renderGroup = (key, name, list, color) => (
        <section key={key} className="sessions-home-group" style={{ '--sessions-group-color': color }}>
            <h4
                className={`sessions-home-group-name${dragOverGroup === key ? ' drag-over-group' : ''}`}
                onDragOver={(e) => {
                    if (!dragPayloadRef.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOver(null);
                    setDragOverGroup(key);
                }}
                onDragLeave={() => setDragOverGroup((prev) => (prev === key ? null : prev))}
                onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const payload = dragPayloadRef.current;
                    resetDrag();
                    if (!payload) return;
                    onAssignGroup(payload.id, key === '__ungrouped__' ? null : key);
                }}
            >
                <span className="sessions-home-dot" />
                <span className="sessions-home-group-text">{name}</span>
                <span className="sessions-home-count">{list.length}</span>
            </h4>
            <div className="sessions-home-grid">
                {list.length > 0
                    ? list.map((session) => renderItem(session, color))
                    : <div className="sessions-home-empty">（暂无会话）</div>}
            </div>
        </section>
    );

    return (
        <div className="sessions-home">
            <div className="sessions-home-head">
                <div className="sessions-home-title">会话主页</div>
                <div className="sessions-home-sub">
                    共 {sessions.length} 个会话 · 点击打开 · 拖动可排序 / 拖到组名可换组
                </div>
            </div>

            {folders.map((folder) => {
                const children = groupsInFolder(folder.id);
                const sessionCount = children.reduce(
                    (sum, g) => sum + (buckets.get(g.id)?.length || 0),
                    0
                );
                return (
                    <section
                        key={folder.id}
                        className="sessions-home-folder"
                        style={{ '--sessions-group-color': colorVarFor(folder.id) }}
                    >
                        <h4 className="sessions-home-folder-name">
                            <svg viewBox="0 0 24 24" className="sessions-home-folder-icon"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" /></svg>
                            <span className="sessions-home-folder-text">{folder.name}</span>
                            <span className="sessions-home-count">{children.length} 组 · {sessionCount} 个会话</span>
                        </h4>
                        <div className="sessions-home-folder-body">
                            {children.length > 0
                                ? children.map((g) => renderGroup(g.id, g.name, buckets.get(g.id) || [], colorVarFor(g.id)))
                                : <div className="sessions-home-empty">（空文件夹）</div>}
                        </div>
                    </section>
                );
            })}

            {topGroups.map((group) =>
                renderGroup(group.id, group.name, buckets.get(group.id) || [], colorVarFor(group.id))
            )}

            {ungrouped.length > 0 &&
                renderGroup(
                    '__ungrouped__',
                    groupsSorted.length > 0 ? '未分组' : '全部会话',
                    ungrouped,
                    'var(--echo-accent)'
                )}
        </div>
    );
}


export default memo(SessionsHome);
