import { memo, useRef, useState } from 'react';
import { ECHO_CONFIG } from '../constants.js';
import { sessionInfoText } from '../utils/format.js';

/**
 * 会话侧栏：分组、会话条目、双击重命名、拖拽排序 / 拖入分组。
 * 拖拽用原生 HTML5 DnD，与旧实现一致；内部拖拽期间要通知父级
 * 屏蔽“文件拖入导入”的遮罩。
 */
function SessionSidebar({
    open,
    onClose,
    groups,
    sessions,
    currentId,
    onSelect,
    onRename,
    onDelete,
    onCreateGroup,
    onRenameGroup,
    onDeleteGroup,
    onToggleGroup,
    onMoveSession,
    onAssignGroup,
    onMoveGroup,
    onImport,
    onInternalDragChange,
}) {
    const [renamingId, setRenamingId] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [draggingId, setDraggingId] = useState(null);
    const [draggingGroupId, setDraggingGroupId] = useState(null);
    const [dragOver, setDragOver] = useState(null); // { id, pos: 'above' | 'below' }
    const [dragOverGroup, setDragOverGroup] = useState(null);
    const [groupDropTarget, setGroupDropTarget] = useState(null); // { id, pos }
    const dragPayloadRef = useRef(null);
    const clickTimerRef = useRef(null);

    const groupsSorted = [...groups].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const resetDrag = () => {
        dragPayloadRef.current = null;
        setDraggingId(null);
        setDraggingGroupId(null);
        setDragOver(null);
        setDragOverGroup(null);
        setGroupDropTarget(null);
        onInternalDragChange?.(false);
    };

    const readPayload = (event) => {
        if (dragPayloadRef.current) return dragPayloadRef.current;
        try {
            return JSON.parse(event.dataTransfer.getData('text/plain'));
        } catch {
            return null;
        }
    };

    const beginRename = (session) => {
        clearTimeout(clickTimerRef.current);
        setRenamingId(session.id);
        setRenameValue(session.name);
    };

    const commitRename = (session) => {
        const next = renameValue.trim();
        if (next && next !== session.name) onRename(session.id, next);
        setRenamingId(null);
    };

    const handleGroupCreate = () => {
        const name = window.prompt('分组名称：', '新分组');
        if (name && name.trim()) onCreateGroup(name.trim());
    };

    const handleGroupRename = (group) => {
        const name = window.prompt('重命名分组：', group.name);
        if (name && name.trim() && name.trim() !== group.name) onRenameGroup(group.id, name.trim());
    };

    const renderSessionItem = (session) => {
        const isActive = session.id === currentId;
        const isRenaming = renamingId === session.id;
        const dragClass = dragOver?.id === session.id ? ` drag-${dragOver.pos}` : '';

        return (
            <div
                key={session.id}
                className={`file-item${isActive ? ' active' : ''}${draggingId === session.id ? ' dragging' : ''}${dragClass}`}
                draggable={!isRenaming}
                data-id={session.id}
                onDragStart={(e) => {
                    e.stopPropagation();
                    const payload = { type: 'session', id: session.id };
                    dragPayloadRef.current = payload;
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                    setDraggingId(session.id);
                    onInternalDragChange?.(true);
                }}
                onDragEnd={() => resetDrag()}
                onDragOver={(e) => {
                    const payload = dragPayloadRef.current;
                    if (!payload || payload.type !== 'session') return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                    setDragOver((prev) =>
                        prev && prev.id === session.id && prev.pos === pos ? prev : { id: session.id, pos }
                    );
                }}
                onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const payload = readPayload(e);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const insertAfter = e.clientY >= rect.top + rect.height / 2;
                    resetDrag();
                    if (!payload || payload.type !== 'session' || payload.id === session.id) return;
                    onMoveSession(payload.id, session.id, insertAfter, session.groupId ?? null);
                }}
                onClick={(e) => {
                    if (e.target.closest('.del-session-btn') || e.target.closest('.file-name-input')) return;
                    clearTimeout(clickTimerRef.current);
                    clickTimerRef.current = setTimeout(() => onSelect(session.id), ECHO_CONFIG.TIMING.CLICK_DELAY);
                }}
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    beginRename(session);
                }}
            >
                <div className="sidebar-text-wrap">
                    {isRenaming ? (
                        <input
                            className="file-name-input"
                            value={renameValue}
                            autoFocus
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => commitRename(session)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); commitRename(session); }
                                if (e.key === 'Escape') { e.preventDefault(); setRenamingId(null); }
                                e.stopPropagation();
                            }}
                        />
                    ) : (
                        <div className="file-name" title="双击重命名">{session.name}</div>
                    )}
                    <div className="file-info">{sessionInfoText(session)}</div>
                </div>
                <div
                    className="del-session-btn"
                    role="presentation"
                    title="删除会话"
                    onClick={(e) => { e.stopPropagation(); onDelete(session.id); }}
                >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                </div>
            </div>
        );
    };

    const buckets = new Map(groupsSorted.map((g) => [g.id, []]));
    const ungrouped = [];
    sessions.forEach((s) => {
        if (s.groupId && buckets.has(s.groupId)) buckets.get(s.groupId).push(s);
        else ungrouped.push(s);
    });

    return (
        <>
            <div className={`sidebar-overlay${open ? ' open' : ''}`}>
                <div className="sidebar-header">
                    <span>会话列表</span>
                    <div className="sidebar-header-actions">
                        <button type="button" className="add-group-btn" onClick={handleGroupCreate} title="新建分组">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" /></svg>
                            分组
                        </button>
                        <button type="button" className="sidebar-add-btn" onClick={onImport} title="导入">+</button>
                    </div>
                </div>

                <div className="file-list">
                    {groupsSorted.map((group) => {
                        const list = buckets.get(group.id) || [];
                        return (
                            <div key={group.id}>
                                <div
                                    className={`group-header${group.collapsed ? ' collapsed' : ''}${draggingGroupId === group.id ? ' dragging' : ''}${dragOverGroup === group.id ? ' drag-over-group' : ''}${groupDropTarget?.id === group.id ? ` drag-${groupDropTarget.pos}` : ''}`}
                                    draggable={group.collapsed}
                                    title={group.collapsed ? '拖动可排序 · 点击展开' : '点击折叠'}
                                    onDragStart={(e) => {
                                        if (!group.collapsed) { e.preventDefault(); return; }
                                        if (e.target.closest('.group-action-btn')) { e.preventDefault(); return; }
                                        const payload = { type: 'group', id: group.id };
                                        dragPayloadRef.current = payload;
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                                        setDraggingGroupId(group.id);
                                        onInternalDragChange?.(true);
                                    }}
                                    onDragEnd={() => resetDrag()}
                                    onDragOver={(e) => {
                                        const payload = dragPayloadRef.current;
                                        if (!payload || payload.id === group.id) return;
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (payload.type === 'group') {
                                            setDragOverGroup(null);
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                                            setGroupDropTarget((prev) =>
                                                prev && prev.id === group.id && prev.pos === pos ? prev : { id: group.id, pos }
                                            );
                                        } else {
                                            setGroupDropTarget(null);
                                            setDragOverGroup(group.id);
                                        }
                                    }}
                                    onDragLeave={() => {
                                        setDragOverGroup((prev) => (prev === group.id ? null : prev));
                                        setGroupDropTarget((prev) => (prev?.id === group.id ? null : prev));
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        const payload = readPayload(e);
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        const insertAfter = e.clientY >= rect.top + rect.height / 2;
                                        resetDrag();
                                        if (!payload) return;
                                        if (payload.type === 'group') onMoveGroup(payload.id, group.id, insertAfter);
                                        else if (payload.type === 'session') onAssignGroup(payload.id, group.id);
                                    }}
                                    onClick={(e) => {
                                        if (e.target.closest('.group-action-btn')) return;
                                        onToggleGroup(group.id);
                                    }}
                                >
                                    <svg viewBox="0 0 24 24" className="group-chevron"><path d="M7 10l5 5 5-5z" /></svg>
                                    <span className="group-name-text">{group.name}</span>
                                    <div className="group-actions">
                                        <button
                                            type="button"
                                            className="group-action-btn"
                                            title="重命名"
                                            onClick={(e) => { e.stopPropagation(); handleGroupRename(group); }}
                                        >
                                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
                                        </button>
                                        <button
                                            type="button"
                                            className="group-action-btn del"
                                            title="删除分组"
                                            onClick={(e) => { e.stopPropagation(); onDeleteGroup(group.id); }}
                                        >
                                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                                        </button>
                                    </div>
                                </div>
                                <div className="group-items" style={{ maxHeight: group.collapsed ? 0 : list.length * 64 + 200 }}>
                                    {list.map(renderSessionItem)}
                                </div>
                            </div>
                        );
                    })}

                    {ungrouped.length > 0 && (
                        <>
                            {groupsSorted.length > 0 && <div className="ungrouped-label">未分组</div>}
                            {ungrouped.map(renderSessionItem)}
                        </>
                    )}
                </div>
            </div>
            <div className="sidebar-backdrop" role="presentation" onClick={onClose} />
        </>
    );
}



export default memo(SessionSidebar);
