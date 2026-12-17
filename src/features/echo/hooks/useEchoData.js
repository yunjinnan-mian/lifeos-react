// 对话存档的数据中枢：会话/分组状态、懒加载、导入、重命名、排序、图片增删。
// 与原 gemini_echo.html 的行为一一对应，但改成 React 的不可变更新。
import { useCallback, useEffect, useRef, useState } from 'react';
import { EchoDB, stripBase64 } from '../db.js';
import { parseGeminiData } from '../utils/parser.js';
import { generateId, deriveFirstMessageTime, deriveLastMessageTime } from '../utils/format.js';
import { compressWebp } from '../utils/image.js';
import { createTurnsFileName } from '../utils/backup.js';
import { ECHO_CONFIG } from '../constants.js';

export function useEchoData() {
    const [sessions, setSessions] = useState([]);
    const [groups, setGroups] = useState([]);
    const [currentId, setCurrentId] = useState(null);
    const [sync, setSync] = useState({ state: 'idle', label: '云端' });
    const [toast, setToast] = useState({ visible: false, msg: '' });
    const [turnsLoading, setTurnsLoading] = useState(false);
    const [loaded, setLoaded] = useState(false);

    const sessionsRef = useRef([]);
    const groupsRef = useRef([]);
    const currentIdRef = useRef(null);
    const loadingIdsRef = useRef(new Set());
    const aliveRef = useRef(true);
    const toastTimerRef = useRef(null);
    const imgSeqRef = useRef(0);
    const backupRunningRef = useRef(false);

    const commitSessions = useCallback((next) => {
        sessionsRef.current = next;
        setSessions(next);
    }, []);

    const commitGroups = useCallback((next) => {
        groupsRef.current = next;
        setGroups(next);
    }, []);

    const setSyncState = useCallback((state, label) => setSync({ state, label }), []);

    const showToast = useCallback((msg, duration = ECHO_CONFIG.TIMING.TOAST) => {
        setToast({ visible: true, msg });
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => {
            setToast((t) => ({ ...t, visible: false }));
        }, duration);
    }, []);

    useEffect(() => {
        currentIdRef.current = currentId;
    }, [currentId]);

    const patchSessionLocal = useCallback((id, patch) => {
        commitSessions(sessionsRef.current.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    }, [commitSessions]);

    const patchTurnsLocal = useCallback((id, updater) => {
        commitSessions(
            sessionsRef.current.map((s) => (s.id === id ? { ...s, turns: updater(s.turns || []) } : s))
        );
    }, [commitSessions]);

    // ── 启动：一次拉取元数据 + 分组（与原 _cloudRestore 等价）────────────
    const loadAll = useCallback(async () => {
        setSyncState('loading', '加载中…');
        try {
            const [loadedSessions, loadedGroups] = await Promise.all([
                EchoDB.loadSessions(),
                EchoDB.loadGroups(),
            ]);
            if (!aliveRef.current) return;
            commitSessions(loadedSessions);
            commitGroups(loadedGroups);
            setSyncState('ok', `已同步 ${loadedSessions.length} 个`);
            if (loadedSessions.length === 0 && loadedGroups.length === 0) {
                showToast('☁️ 云端暂无会话，请导入文件');
            }
            setCurrentId((prev) =>
                prev && loadedSessions.some((s) => s.id === prev) ? prev : null
            );
            setLoaded(true);
        } catch (err) {
            console.error('[Echo] 云端加载失败:', err);
            if (!aliveRef.current) return;
            setLoaded(true);
            setSyncState('error', '加载失败');
            showToast('⚠️ 云端加载失败：' + (err?.message || err), 5000);
        }
    }, [commitSessions, commitGroups, setSyncState, showToast]);

    useEffect(() => {
        aliveRef.current = true;
        // 用 microtask 触发，避免在 effect 同步阶段 setState
        Promise.resolve().then(loadAll);
        return () => {
            aliveRef.current = false;
            clearTimeout(toastTimerRef.current);
        };
    }, [loadAll]);

    // ── 懒加载：切到未加载 turns 的会话时，从 Storage 取正文 ─────────────
    useEffect(() => {
        if (!currentId) return;
        const session = sessions.find((s) => s.id === currentId);
        if (!session || session.turns !== null) return;
        if (loadingIdsRef.current.has(session.id)) return;

        if (!session.turnsStoragePath) {
            Promise.resolve().then(() => {
                if (aliveRef.current) patchSessionLocal(session.id, { turns: [] });
            });
            return;
        }

        loadingIdsRef.current.add(session.id);

        Promise.resolve().then(async () => {
            if (!aliveRef.current) return;
            setTurnsLoading(true);
            setSyncState('loading', '加载对话…');

            try {
                const turns = await EchoDB.fetchTurns(session.turnsStoragePath);
                if (!aliveRef.current) return;
                if (!sessionsRef.current.some((s) => s.id === session.id)) return;
                patchSessionLocal(session.id, { turns: Array.isArray(turns) ? turns : [] });
                setSyncState('ok', `已同步 ${sessionsRef.current.length} 个`);
            } catch (err) {
                console.error('[Echo] 加载 turns 失败:', err);
                if (!aliveRef.current) return;
                patchSessionLocal(session.id, { turns: [] });
                setSyncState('error', '加载失败');
                showToast('⚠️ 对话加载失败：' + (err?.message || err), 5000);
            } finally {
                loadingIdsRef.current.delete(session.id);
                if (aliveRef.current) setTurnsLoading(false);
            }
        });
    }, [sessions, currentId, patchSessionLocal, setSyncState, showToast]);

    const selectSession = useCallback((id) => setCurrentId(id), []);

    // ── 会话元数据 ────────────────────────────────────────────────
    const renameSession = useCallback((id, name) => {
        const nextName = (name || '').trim();
        if (!nextName) return;
        patchSessionLocal(id, { name: nextName });
        setSyncState('loading', '同步中…');
        EchoDB.patchSession(id, { name: nextName })
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 重命名同步失败:', err);
                if (!aliveRef.current) return;
                setSyncState('error', '同步失败');
                showToast('⚠️ 重命名云端同步失败', 4000);
            });
    }, [patchSessionLocal, setSyncState, showToast]);

    const deleteSession = useCallback((id) => {
        const target = sessionsRef.current.find((s) => s.id === id);
        if (!target) return;
        if (!window.confirm('确定删除此会话吗？')) return;

        const next = sessionsRef.current.filter((s) => s.id !== id);
        commitSessions(next);
        // 删除当前会话后回到会话主页，而不是自动打开下一个
        if (currentIdRef.current === id) setCurrentId(null);

        setSyncState('loading', '删除中…');
        EchoDB.deleteSessionCompletely(target)
            .then(() => {
                if (!aliveRef.current) return;
                setSyncState('ok', '已同步');
                showToast('🗑️ 已从云端删除');
            })
            .catch((err) => {
                console.error('[Echo] 删除会话失败:', err);
                if (!aliveRef.current) return;
                setSyncState('error', '删除失败');
                showToast('⚠️ 云端删除失败：' + (err?.message || err), 5000);
            });
    }, [commitSessions, setSyncState, showToast]);

    /** 批量写回 sortOrder + groupId */
    const persistOrder = useCallback((list) => {
        setSyncState('loading', '同步中…');
        Promise.all(
            list.map((s) => EchoDB.patchSession(s.id, { sortOrder: s.sortOrder, groupId: s.groupId ?? null }))
        )
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 排序/分组同步失败:', err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [setSyncState]);

    /** 拖拽排序：把 dragId 插到 targetId 前/后，并归入目标所在分组 */
    const moveSession = useCallback((dragId, targetId, insertAfter, targetGroupId) => {
        if (!dragId || !targetId || dragId === targetId) return;
        const list = [...sessionsRef.current];
        const from = list.findIndex((s) => s.id === dragId);
        if (from < 0) return;
        const [moved] = list.splice(from, 1);
        const to = list.findIndex((s) => s.id === targetId);
        if (to < 0) return;
        list.splice(insertAfter ? to + 1 : to, 0, { ...moved, groupId: targetGroupId ?? null });
        const next = list.map((s, i) => ({ ...s, sortOrder: i }));
        commitSessions(next);
        persistOrder(next);
    }, [commitSessions, persistOrder]);

    /** 拖到分组标题：只改 groupId，不改顺序位置 */
    const assignGroup = useCallback((sessionId, groupId) => {
        const next = sessionsRef.current.map((s, i) => ({
            ...s,
            sortOrder: i,
            groupId: s.id === sessionId ? groupId : s.groupId,
        }));
        commitSessions(next);
        persistOrder(next);
    }, [commitSessions, persistOrder]);

    /** 批量写回分组 / 文件夹（排序、父子关系一起落库） */
    const persistGroupsOrder = useCallback((list) => {
        if (!list || list.length === 0) return;
        setSyncState('loading', '同步中…');
        Promise.all(list.map((g) => EchoDB.saveGroup(g)))
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 分组排序同步失败:', err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [setSyncState]);

    /** 同层同类型（group / folder）的兄弟节点，按 sortOrder 排序 */
    const groupSiblings = useCallback((list, parentId, kind) => (
        list
            .filter((g) => (g.kind ?? 'group') === kind && (g.parentId ?? null) === (parentId ?? null))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    ), []);

    /** 同层同类型的下一个 sortOrder */
    const nextSortOrder = useCallback((list, parentId, kind) => (
        groupSiblings(list, parentId, kind).reduce((max, g) => Math.max(max, g.sortOrder ?? 0), -1) + 1
    ), [groupSiblings]);

    const persistOneGroup = useCallback((nextGroup, errorLabel) => {
        setSyncState('loading', '同步中…');
        EchoDB.saveGroup(nextGroup)
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error(`[Echo] ${errorLabel}:`, err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [setSyncState]);

    /** 拖拽分组排序：拖到另一个分组上时，同时归入它所在的文件夹 */
    const moveGroup = useCallback((dragId, targetId, insertAfter) => {
        if (!dragId || !targetId || dragId === targetId) return;
        const list = groupsRef.current;
        const drag = list.find((g) => g.id === dragId);
        const target = list.find((g) => g.id === targetId);
        if (!drag || !target) return;
        if ((drag.kind ?? 'group') !== 'group' || (target.kind ?? 'group') !== 'group') return;

        const parentId = target.parentId ?? null;
        const siblings = groupSiblings(list, parentId, 'group').filter((g) => g.id !== dragId);
        const targetIdx = siblings.findIndex((g) => g.id === targetId);
        if (targetIdx < 0) return;

        siblings.splice(insertAfter ? targetIdx + 1 : targetIdx, 0, drag);
        const ordered = siblings.map((g, i) => ({ ...g, sortOrder: i, parentId }));
        const orderMap = new Map(ordered.map((g) => [g.id, g.sortOrder]));
        commitGroups(list.map((g) => (
            orderMap.has(g.id) ? { ...g, sortOrder: orderMap.get(g.id), parentId } : g
        )));
        persistGroupsOrder(ordered);
    }, [commitGroups, groupSiblings, persistGroupsOrder]);

    /** 拖拽文件夹排序（文件夹只在最外层互相排序） */
    const moveFolder = useCallback((dragId, targetId, insertAfter) => {
        if (!dragId || !targetId || dragId === targetId) return;
        const list = groupsRef.current;
        const drag = list.find((g) => g.id === dragId);
        const target = list.find((g) => g.id === targetId);
        if (!drag || !target) return;
        if ((drag.kind ?? 'group') !== 'folder' || (target.kind ?? 'group') !== 'folder') return;

        const siblings = groupSiblings(list, null, 'folder').filter((g) => g.id !== dragId);
        const targetIdx = siblings.findIndex((g) => g.id === targetId);
        if (targetIdx < 0) return;

        siblings.splice(insertAfter ? targetIdx + 1 : targetIdx, 0, drag);
        const ordered = siblings.map((g, i) => ({ ...g, sortOrder: i }));
        const orderMap = new Map(ordered.map((g) => [g.id, g.sortOrder]));
        commitGroups(list.map((g) => (
            orderMap.has(g.id) ? { ...g, sortOrder: orderMap.get(g.id) } : g
        )));
        persistGroupsOrder(ordered);
    }, [commitGroups, groupSiblings, persistGroupsOrder]);

    /** 拖到文件夹标题：把分组放进文件夹 */
    const assignGroupToFolder = useCallback((groupId, folderId) => {
        if (!groupId || !folderId) return;
        const list = groupsRef.current;
        const group = list.find((g) => g.id === groupId);
        const folder = list.find((g) => g.id === folderId);
        if (!group || !folder) return;
        if ((group.kind ?? 'group') !== 'group' || (folder.kind ?? 'group') !== 'folder') return;
        if ((group.parentId ?? null) === folderId) return;

        const nextGroup = { ...group, parentId: folderId, sortOrder: nextSortOrder(list, folderId, 'group') };
        commitGroups(list.map((g) => (g.id === groupId ? nextGroup : g)));
        persistOneGroup(nextGroup, '移动分组到文件夹失败');
    }, [commitGroups, nextSortOrder, persistOneGroup]);

    /** 移出文件夹：分组回到最外层 */
    const removeGroupFromFolder = useCallback((groupId) => {
        const list = groupsRef.current;
        const group = list.find((g) => g.id === groupId);
        if (!group || !group.parentId) return;

        const nextGroup = { ...group, parentId: null, sortOrder: nextSortOrder(list, null, 'group') };
        commitGroups(list.map((g) => (g.id === groupId ? nextGroup : g)));
        persistOneGroup(nextGroup, '移出文件夹失败');
    }, [commitGroups, nextSortOrder, persistOneGroup]);


    // ── 分组 / 文件夹 CRUD ───────────────────────────────────────
    const createGroup = useCallback((name, parentId = null) => {
        const groupName = (name || '').trim();
        if (!groupName) return null;
        const list = groupsRef.current;
        const parent = parentId
            ? list.find((g) => g.id === parentId && (g.kind ?? 'group') === 'folder')
            : null;
        const group = {
            id: generateId(),
            name: groupName,
            kind: 'group',
            parentId: parent ? parent.id : null,
            sortOrder: nextSortOrder(list, parent ? parent.id : null, 'group'),
            collapsed: false,
        };
        commitGroups([...list, group]);
        persistOneGroup(group, '保存分组失败');
        return group;
    }, [commitGroups, nextSortOrder, persistOneGroup]);

    const createFolder = useCallback((name) => {
        const folderName = (name || '').trim();
        if (!folderName) return null;
        const list = groupsRef.current;
        const folder = {
            id: generateId(),
            name: folderName,
            kind: 'folder',
            parentId: null,
            sortOrder: nextSortOrder(list, null, 'folder'),
            collapsed: false,
        };
        commitGroups([...list, folder]);
        persistOneGroup(folder, '保存文件夹失败');
        return folder;
    }, [commitGroups, nextSortOrder, persistOneGroup]);

    const renameGroup = useCallback((groupId, name) => {
        const groupName = (name || '').trim();
        if (!groupName) return;
        const group = groupsRef.current.find((g) => g.id === groupId);
        if (!group) return;
        const nextGroup = { ...group, name: groupName };
        commitGroups(groupsRef.current.map((g) => (g.id === groupId ? nextGroup : g)));
        EchoDB.saveGroup(nextGroup)
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 重命名分组失败:', err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [commitGroups, setSyncState]);

    const toggleGroupCollapsed = useCallback((groupId) => {
        const group = groupsRef.current.find((g) => g.id === groupId);
        if (!group) return;
        const nextGroup = { ...group, collapsed: !group.collapsed };
        commitGroups(groupsRef.current.map((g) => (g.id === groupId ? nextGroup : g)));
        EchoDB.saveGroup(nextGroup).catch((err) => console.error('[Echo] 折叠状态同步失败:', err));
    }, [commitGroups]);

    const deleteGroup = useCallback((groupId) => {
        const group = groupsRef.current.find((g) => g.id === groupId);
        if (!group) return;
        // 文件夹走 deleteFolder：这里只处理普通分组，避免误删后子分组变成孤儿
        if ((group.kind ?? 'group') !== 'group') return;
        if (!window.confirm('删除分组？其中的会话将移至未分组。')) return;
        const affected = sessionsRef.current.filter((s) => s.groupId === groupId).map((s) => s.id);
        commitSessions(sessionsRef.current.map((s) => (s.groupId === groupId ? { ...s, groupId: null } : s)));
        commitGroups(groupsRef.current.filter((g) => g.id !== groupId));
        EchoDB.deleteGroup(groupId)
            .then(() => Promise.all(affected.map((id) => EchoDB.patchSession(id, { groupId: null }))))
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 删除分组失败:', err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [commitSessions, commitGroups, setSyncState]);

    /** 删除文件夹：里面的分组移到最外层，会话不受影响 */
    const deleteFolder = useCallback((folderId) => {
        const list = groupsRef.current;
        const folder = list.find((g) => g.id === folderId && (g.kind ?? 'group') === 'folder');
        if (!folder) return;
        if (!window.confirm('删除文件夹？其中的分组会移到最外层，分组里的会话不受影响。')) return;

        const children = groupSiblings(list, folderId, 'group');
        const startOrder = nextSortOrder(list, null, 'group');
        const moved = children.map((g, i) => ({ ...g, parentId: null, sortOrder: startOrder + i }));
        const movedMap = new Map(moved.map((g) => [g.id, g]));
        commitGroups(
            list
                .filter((g) => g.id !== folderId)
                .map((g) => movedMap.get(g.id) ?? g)
        );

        setSyncState('loading', '同步中…');
        EchoDB.deleteGroup(folderId)
            .then(() => Promise.all(moved.map((g) => EchoDB.saveGroup(g))))
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 删除文件夹失败:', err);
                if (aliveRef.current) setSyncState('error', '同步失败');
            });
    }, [commitGroups, groupSiblings, nextSortOrder, setSyncState]);

    // ── 导入：Gemini JSON → Turn → 新 Session（Storage + Firestore）────
    const importFiles = useCallback(async (fileList) => {
        const files = Array.from(fileList || []);
        for (const file of files) {
            let json;
            try {
                json = JSON.parse(await file.text());
            } catch {
                alert(`导入失败：文件不是有效的 JSON 格式。\n文件名：${file.name}`);
                continue;
            }

            const turns = parseGeminiData(json);
            if (turns === null) {
                const keys = json && typeof json === 'object' ? Object.keys(json).slice(0, 8) : [];
                alert(
                    '导入失败：无法识别文件结构。\n' +
                    (keys.length
                        ? `顶层字段：${keys.join(', ')}\n`
                        : '（顶层不是对象，或字段为空）\n') +
                    '请确认这是 Gemini 导出的聊天记录文件。'
                );
                continue;
            }
            if (turns.length === 0) {
                alert(`导入成功，但文件中没有有效的对话内容。\n文件名：${file.name}`);
                continue;
            }

            const now = new Date().toISOString();
            const session = {
                id: generateId(),
                name: file.name.replace(/\.(json|txt)$/i, ''),
                turns,
                systemInstruction: json.systemInstruction?.text ?? '',
                modelName: json.runSettings?.model?.replace(/^models\//, '') ?? '',
                createdAt: now,
                updatedAt: now,
                sortOrder: sessionsRef.current.length,
                groupId: null,
                firstMessageTime: deriveFirstMessageTime(turns),
                lastMessageTime: deriveLastMessageTime(turns),
                turnsStoragePath: null,
                turnsUrl: null,
            };

            commitSessions([...sessionsRef.current, session]);
            setCurrentId(session.id);
            setSyncState('loading', '同步中…');

            try {
                await EchoDB.createSession(session);
                if (!aliveRef.current) continue;
                patchSessionLocal(session.id, {
                    turnsStoragePath: `sessions/${session.id}.json`,
                    updatedAt: new Date().toISOString(),
                });
                setSyncState('ok', '已同步');
                showToast('✅ 已上传至云端：' + session.name);
            } catch (err) {
                console.error('[Echo] 同步 Session 失败:', err);
                if (!aliveRef.current) continue;
                setSyncState('error', '同步失败');
                showToast('⚠️ 云端同步失败，仅保存在本地。\n' + (err?.message || err), 5000);
            }
        }
    }, [commitSessions, patchSessionLocal, setSyncState, showToast]);

    // ── 元数据持久化（System Prompt 等）───────────────────────────
    const persistSessionPatch = useCallback((id, patch, { errorToast = '⚠️ 云端同步失败' } = {}) => {
        setSyncState('loading', '同步中…');
        EchoDB.patchSession(id, patch)
            .then(() => { if (aliveRef.current) setSyncState('ok', '已同步'); })
            .catch((err) => {
                console.error('[Echo] 元数据同步失败:', err);
                if (!aliveRef.current) return;
                setSyncState('error', '同步失败');
                if (errorToast) showToast(errorToast, 4000);
            });
    }, [setSyncState, showToast]);

    // ── 图片：插入（乐观预览 → WebP 上传 → 重传 turns）────────────
    const insertImage = useCallback(async (turnIndex, file) => {
        const sessionId = currentIdRef.current;
        if (!sessionId || !file) return;

        imgSeqRef.current += 1;
        const imgId = `img-${imgSeqRef.current}-${Date.now()}`;
        const previewUrl = URL.createObjectURL(file);

        patchTurnsLocal(sessionId, (turns) =>
            turns.map((t, i) =>
                i === turnIndex ? { ...t, images: [...(t.images || []), { id: imgId, base64: previewUrl }] } : t
            )
        );
        setSyncState('loading', '上传图片…');

        try {
            const blob = await compressWebp(file);
            const storagePath = `attachments/${sessionId}_${imgId}.webp`;
            const photoUrl = await EchoDB.uploadPhoto(storagePath, blob);
            URL.revokeObjectURL(previewUrl);

            // 竞态兜底：上传期间会话或图片可能已被删除
            const session = sessionsRef.current.find((s) => s.id === sessionId);
            const stillThere = session?.turns?.[turnIndex]?.images?.some((img) => img.id === imgId);
            if (!session || !stillThere) {
                await EchoDB.deletePhoto(storagePath).catch(() => {});
                if (aliveRef.current) setSyncState('ok', '已同步');
                return;
            }

            patchTurnsLocal(sessionId, (turns) =>
                turns.map((t, i) =>
                    i === turnIndex
                        ? {
                            ...t,
                            images: (t.images || []).map((img) =>
                                img.id === imgId ? { id: imgId, photoUrl, photoStoragePath: storagePath } : img
                            ),
                        }
                        : t
                )
            );

            const updated = sessionsRef.current.find((s) => s.id === sessionId);
            if (updated) {
                const { path, url } = await EchoDB.uploadSessionTurns(sessionId, updated.turns);
                patchSessionLocal(sessionId, { turnsStoragePath: path, turnsUrl: url });
            }

            if (!aliveRef.current) return;
            setSyncState('ok', '已同步');
            showToast('🖼️ 图片已上传');
        } catch (err) {
            console.error('[Echo] 图片上传失败:', err);
            URL.revokeObjectURL(previewUrl);
            patchTurnsLocal(sessionId, (turns) =>
                turns.map((t, i) =>
                    i === turnIndex
                        ? { ...t, images: (t.images || []).filter((img) => img.id !== imgId) }
                        : t
                )
            );
            if (!aliveRef.current) return;
            setSyncState('error', '上传失败');
            showToast('⚠️ 图片上传失败，请检查网络后重试', 5000);
        }
    }, [patchTurnsLocal, patchSessionLocal, setSyncState, showToast]);

    // ── 图片：删除（本地 → Storage → 重传 turns）──────────────────
    const deleteImage = useCallback(async (turnIndex, imgId) => {
        const sessionId = currentIdRef.current;
        const session = sessionsRef.current.find((s) => s.id === sessionId);
        if (!session) return;

        const target = (session.turns?.[turnIndex]?.images || []).find((img) => img.id === imgId);
        patchTurnsLocal(sessionId, (turns) =>
            turns.map((t, i) =>
                i === turnIndex
                    ? { ...t, images: (t.images || []).filter((img) => img.id !== imgId) }
                    : t
            )
        );

        if (target?.photoStoragePath) {
            EchoDB.deletePhoto(target.photoStoragePath).catch(() => {});
        }

        const updated = sessionsRef.current.find((s) => s.id === sessionId);
        if (!updated) return;
        try {
            const { path, url } = await EchoDB.uploadSessionTurns(sessionId, updated.turns);
            patchSessionLocal(sessionId, { turnsStoragePath: path, turnsUrl: url });
        } catch (err) {
            console.error('[Echo] 更新 turns 失败:', err);
        }
    }, [patchTurnsLocal, patchSessionLocal]);

    // ── 整库备份：逐个取 Storage 里的 turns JSON 原文，返回 { manifest, files } ──
    const backupAll = useCallback(async () => {
        if (backupRunningRef.current) return null;

        const list = [...sessionsRef.current].sort(
            (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
        );
        if (list.length === 0) {
            showToast('没有可备份的会话');
            return null;
        }

        backupRunningRef.current = true;
        setSyncState('loading', `备份中… 0/${list.length}`);

        const files = {};
        const failed = [];
        const sessionMeta = [];
        const usedNames = new Set();

        try {
            for (let i = 0; i < list.length; i += 1) {
                const session = list[i];
                let text = null;

                // 优先取 Storage 原件；未上传过（或读取失败）时用本地已加载内容兜底
                if (session.turnsStoragePath) {
                    try {
                        text = await EchoDB.fetchTurnsText(session.turnsStoragePath);
                    } catch (err) {
                        console.warn('[Echo] 备份读取 turns 失败:', err, session.name);
                    }
                }
                if (text == null && Array.isArray(session.turns)) {
                    text = JSON.stringify(stripBase64(session.turns), null, 2);
                }
                if (text == null) failed.push(session.name);

                const turnsFile = createTurnsFileName(session.name, usedNames);
                if (text != null) files[turnsFile] = text;

                sessionMeta.push({
                    id: session.id,
                    name: session.name,
                    systemInstruction: session.systemInstruction ?? '',
                    modelName: session.modelName ?? '',
                    sortOrder: session.sortOrder ?? 0,
                    groupId: session.groupId ?? null,
                    createdAt: session.createdAt ?? null,
                    updatedAt: session.updatedAt ?? null,
                    firstMessageTime: session.firstMessageTime ?? null,
                    lastMessageTime: session.lastMessageTime ?? null,
                    turnCount: Array.isArray(session.turns) ? session.turns.length : session.turnCount ?? 0,
                    turnsStoragePath: session.turnsStoragePath ?? null,
                    turnsUrl: session.turnsUrl ?? null,
                    turnsFile: text != null ? turnsFile : null,
                });

                if (!aliveRef.current) return null;
                setSyncState('loading', `备份中… ${i + 1}/${list.length}`);
            }

            const manifest = {
                app: 'lifeos-echo',
                version: 1,
                exportedAt: new Date().toISOString(),
                note: 'Firestore notes 集合元数据 + Storage sessions/<id>.json 原文；turnsFile 指向包内文件。',
                groups: [...groupsRef.current]
                    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                    .map((g) => ({
                        id: g.id,
                        name: g.name,
                        kind: g.kind ?? 'group',
                        parentId: g.parentId ?? null,
                        sortOrder: g.sortOrder ?? 0,
                        collapsed: g.collapsed ?? false,
                        updatedAt: g.updatedAt ?? null,
                    })),
                sessions: sessionMeta,
            };

            if (!aliveRef.current) return null;
            if (failed.length > 0) {
                setSyncState('error', '备份完成（部分失败）');
                showToast(
                    `⚠️ ${failed.length} 个会话未读取到正文，已跳过：` +
                    `${failed.slice(0, 3).join('、')}${failed.length > 3 ? '…' : ''}`,
                    5000
                );
            } else {
                setSyncState('ok', '已同步');
            }
            return { manifest, files };
        } finally {
            backupRunningRef.current = false;
        }
    }, [setSyncState, showToast]);

    return {
        sessions,
        groups,
        currentId,
        currentSession: sessions.find((s) => s.id === currentId) || null,
        sync,
        toast,
        turnsLoading,
        loaded,
        setSyncState,
        showToast,
        loadAll,
        selectSession,
        renameSession,
        deleteSession,
        moveSession,
        assignGroup,
        moveGroup,
        moveFolder,
        createGroup,
        createFolder,
        renameGroup,
        deleteGroup,
        deleteFolder,
        assignGroupToFolder,
        removeGroupFromFolder,
        toggleGroupCollapsed,
        importFiles,
        patchSessionLocal,
        persistSessionPatch,
        insertImage,
        deleteImage,
        backupAll,
    };
}



