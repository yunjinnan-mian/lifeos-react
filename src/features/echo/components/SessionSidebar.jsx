import { memo, useRef, useState } from 'react';
import { ECHO_CONFIG } from '../constants.js';
import { sessionInfoText } from '../utils/format.js';

/**
 * 会话侧栏：文件夹 → 分组 → 会话 两级归类。
 * - 文件夹（kind = 'folder'）里装分组；分组（kind = 'group'）里装会话。
 * - 分组 / 文件夹都可拖拽排序；把分组拖到文件夹标题上即归入该文件夹。
 * - 拖拽用原生 HTML5 DnD；内部拖拽期间要通知父级屏蔽“文件拖入导入”的遮罩。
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
    onCreateFolder,
    onRenameGroup,
    onDeleteGroup,
    onDeleteFolder,
    onToggleGroup,
    onMoveSession,
    onAssignGroup,
    onAssignGroupToFolder,
    onRemoveGroupFromFolder,
    onMoveGroup,
    onMoveFolder,
    onInternalDragChange,
}) {
    const [renamingId, setRenamingId] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [draggingId, setDraggingId] = useState(null);
    const [draggingGroupId, setDraggingGroupId] = useState(null);
    const [dragOver, setDragOver] = useState(null); // { id, pos: 'above' | 'below' }
    const [dragOverGroup, setDragOverGroup] = useState(null);
    const [groupDropTarget, setGroupDropTarget] = useState(null); // { id, pos }
    const [dragOverFolder, setDragOverFolder] = useState(null);
    const [folderDropTarget, setFolderDropTarget] = useState(null); // { id, pos }
    const dragPayloadRef = useRef(null);
    const clickTimerRef = useRef(null);

    const kindOf = (group) => (group?.kind === 'folder' ? 'folder' : 'group');
    const groupsSorted = [...groups].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const folders = groupsSorted.filter((g) => kindOf(g) === 'folder');
    const topGroups = groupsSorted.filter((g) => kindOf(g) === 'group' && !g.parentId);
    const groupsInFolder = (folderId) => groupsSorted.filter(
        (g) => kindOf(g) === 'group' && g.parentId === folderId
    );

    const resetDrag = () => {
        dragPayloadRef.current = null;
        setDraggingId(null);
        setDraggingGroupId(null);
        setDragOver(null);
        setDragOverGroup(null);
        setGroupDropTarget(null);
        setDragOverFolder(null);
        setFolderDropTarget(null);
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

    const handleGroupCreate = (parentId = null) => {
        const name = window.prompt(parentId ? '分组名称（放入该文件夹）：' : '分组名称：', '新分组');
        if (name && name.trim()) onCreateGroup(name.trim(), parentId);
    };

    const handleFolderCreate = () => {
        const name = window.prompt('文件夹名称：', '新文件夹');
        if (name && name.trim()) onCreateFolder(name.trim());
    };

    const handleGroupRename = (group) => {
        const label = kindOf(group) === 'folder' ? '文件夹' : '分组';
        const name = window.prompt(`重命名${label}：`, group.name);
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


    const buckets = new Map(
        groupsSorted.filter((g) => kindOf(g) === 'group').map((g) => [g.id, []])
    );
    const ungrouped = [];
    sessions.forEach((s) => {
        if (s.groupId && buckets.has(s.groupId)) buckets.get(s.groupId).push(s);
        else ungrouped.push(s);
    });

    const renderGroup = (group) => {
        const list = buckets.get(group.id) || [];
        const dropClass = groupDropTarget?.id === group.id ? ` drag-${groupDropTarget.pos}` : '';

        return (
            <div key={group.id} className="group-block">
                <div
                    className={`group-header${group.collapsed ? ' collapsed' : ''}${draggingGroupId === group.id ? ' dragging' : ''}${dragOverGroup === group.id ? ' drag-over-group' : ''}${dropClass}`}
                    draggable
                    title={group.collapsed ? '拖动可排序 / 拖到文件夹可归档 · 点击展开' : '拖动可排序 · 点击折叠'}
                    onDragStart={(e) => {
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
                        if (!payload || payload.id === group.id || payload.type === 'folder') return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (payload.type === 'group') {
                            setDragOverGroup(null);
                            const rect = e.currentTarget.getBoundingClientRect();
                            const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                            setGroupDropTarget((prev) => (
                                prev && prev.id === group.id && prev.pos === pos ? prev : { id: group.id, pos }
                            ));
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
                        {group.parentId ? (
                            <button
                                type="button"
                                className="group-action-btn"
                                title="移出文件夹"
                                onClick={(e) => { e.stopPropagation(); onRemoveGroupFromFolder(group.id); }}
                            >
                                <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 4l6 6h-4v5h-4v-5H6l6-6zM4 20h16v-2H4v2z" /></svg>
                            </button>
                        ) : null}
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
    };


    const renderFolder = (folder) => {
        const children = groupsInFolder(folder.id);
        const dropClass = folderDropTarget?.id === folder.id ? ` drag-${folderDropTarget.pos}` : '';

        return (
            <div key={folder.id} className="folder-block">
                <div
                    className={`folder-header${folder.collapsed ? ' collapsed' : ''}${draggingGroupId === folder.id ? ' dragging' : ''}${dragOverFolder === folder.id ? ' drag-over-group' : ''}${dropClass}`}
                    draggable
                    title={folder.collapsed ? '拖动可排序 · 点击展开' : '拖动可排序 · 点击折叠'}
                    onDragStart={(e) => {
                        if (e.target.closest('.group-action-btn')) { e.preventDefault(); return; }
                        const payload = { type: 'folder', id: folder.id };
                        dragPayloadRef.current = payload;
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                        setDraggingGroupId(folder.id);
                        onInternalDragChange?.(true);
                    }}
                    onDragEnd={() => resetDrag()}
                    onDragOver={(e) => {
                        const payload = dragPayloadRef.current;
                        if (!payload || payload.id === folder.id) return;
                        if (payload.type === 'folder') {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragOverFolder(null);
                            const rect = e.currentTarget.getBoundingClientRect();
                            const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                            setFolderDropTarget((prev) => (
                                prev && prev.id === folder.id && prev.pos === pos ? prev : { id: folder.id, pos }
                            ));
                        } else if (payload.type === 'group') {
                            e.preventDefault();
                            e.stopPropagation();
                            setFolderDropTarget(null);
                            setDragOverFolder(folder.id);
                        }
                    }}
                    onDragLeave={() => {
                        setDragOverFolder((prev) => (prev === folder.id ? null : prev));
                        setFolderDropTarget((prev) => (prev?.id === folder.id ? null : prev));
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const payload = readPayload(e);
                        const rect = e.currentTarget.getBoundingClientRect();
                        const insertAfter = e.clientY >= rect.top + rect.height / 2;
                        resetDrag();
                        if (!payload) return;
                        if (payload.type === 'folder') onMoveFolder(payload.id, folder.id, insertAfter);
                        else if (payload.type === 'group') onAssignGroupToFolder(payload.id, folder.id);
                    }}
                    onClick={(e) => {
                        if (e.target.closest('.group-action-btn')) return;
                        onToggleGroup(folder.id);
                    }}
                >
                    <svg viewBox="0 0 24 24" className="group-chevron"><path d="M7 10l5 5 5-5z" /></svg>
                    <svg viewBox="0 0 24 24" className="folder-icon"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" /></svg>
                    <span className="folder-name-text">{folder.name}</span>
                    <span className="folder-count">{children.length} 组</span>
                    <div className="group-actions">
                        <button
                            type="button"
                            className="group-action-btn"
                            title="在文件夹内新建分组"
                            onClick={(e) => { e.stopPropagation(); handleGroupCreate(folder.id); }}
                        >
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" /></svg>
                        </button>
                        <button
                            type="button"
                            className="group-action-btn"
                            title="重命名文件夹"
                            onClick={(e) => { e.stopPropagation(); handleGroupRename(folder); }}
                        >
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
                        </button>
                        <button
                            type="button"
                            className="group-action-btn del"
                            title="删除文件夹"
                            onClick={(e) => { e.stopPropagation(); onDeleteFolder(folder.id); }}
                        >
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                        </button>
                    </div>
                </div>
                <div className={`folder-items${folder.collapsed ? ' collapsed' : ''}`}>
                    {children.length > 0
                        ? children.map(renderGroup)
                        : <div className="folder-empty">空文件夹 · 把分组拖进来</div>}
                </div>
            </div>
        );
    };


    return (
        <>
            <div className={`sidebar-overlay${open ? ' open' : ''}`}>
                <div className="sidebar-header">
                    <span>会话列表</span>
                    <div className="sidebar-header-actions">
                        <button type="button" className="add-group-btn" onClick={handleFolderCreate} title="新建文件夹（分组的分组）">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10zm-5-5h-2v2h-2v-2h-2v-2h2V9h2v2h2v2z" /></svg>
                            文件夹
                        </button>
                        <button type="button" className="add-group-btn" onClick={() => handleGroupCreate(null)} title="新建分组">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16zM16 17H5V7h11l3.55 5L16 17z" /></svg>
                            分组
                        </button>
                    </div>
                </div>

                <div className="file-list">
                    {folders.map(renderFolder)}
                    {topGroups.map(renderGroup)}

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

