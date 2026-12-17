import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './echo.css';
import { useEchoData } from './hooks/useEchoData.js';
import { ECHO_CONFIG } from './constants.js';
import { downloadFile, estimateExportSizeMB, sanitizeFilename } from './utils/format.js';
import { buildStandaloneHtml } from './utils/exportHtml.js';
import { buildBackupZip, downloadZip } from './utils/backup.js';
import { toMarkdown, toTXT, toUserMarkdown } from './utils/exportText.js';
import { highlightParts } from './utils/markdown.js';
import { getTurnHaystacks } from './utils/searchIndex.js';
import EchoHeader from './components/EchoHeader.jsx';
import SearchBar from './components/SearchBar.jsx';
import SessionSidebar from './components/SessionSidebar.jsx';
import ChatView from './components/ChatView.jsx';
import ExportMenu from './components/ExportMenu.jsx';
import Toast from './components/Toast.jsx';
import ImageLightbox from './components/ImageLightbox.jsx';

export default function Echo() {
    const echo = useEchoData();
    const {
        sessions,
        groups,
        currentId,
        currentSession,
        sync,
        toast,
        turnsLoading,
        loaded,
        showToast,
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
    } = echo;

    const [dark, setDark] = useState(() => {
        try {
            return localStorage.getItem(ECHO_CONFIG.THEME_KEY) === 'dark';
        } catch {
            return false;
        }
    });
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchInput, setSearchInput] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [scope, setScope] = useState('current');
    const [matches, setMatches] = useState(0);
    const [matchIdx, setMatchIdx] = useState(0);
    const [globalGroups, setGlobalGroups] = useState([]);
    const [globalNotLoaded, setGlobalNotLoaded] = useState(0);
    const [globalTruncated, setGlobalTruncated] = useState(false);
    const [lightbox, setLightbox] = useState(null);
    const [dragActive, setDragActive] = useState(false);
    const [jump, setJump] = useState(null);

    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const pendingImageTurnRef = useRef(null);
    const searchInputRef = useRef(null);
    const chatRef = useRef(null);
    const internalDragRef = useRef(false);
    const navThrottleRef = useRef(0);
    const systemDraftRef = useRef(new Map());

    // ── 主题 ─────────────────────────────────────────────────────
    const toggleTheme = useCallback(() => {
        setDark((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(ECHO_CONFIG.THEME_KEY, next ? 'dark' : 'light');
            } catch {
                /* 无 localStorage 时忽略 */
            }
            return next;
        });
    }, []);

    // ── 搜索状态机 ────────────────────────────────────────────────
    const closeSearch = useCallback(() => {
        setSearchOpen(false);
        setSearchInput('');
        setSearchQuery('');
        setScope('current');
        setMatchIdx(0);
        setGlobalGroups([]);
        setGlobalNotLoaded(0);
        setGlobalTruncated(false);
    }, []);

    const openSearch = useCallback(() => {
        setSearchOpen(true);
    }, []);

    useEffect(() => {
        if (!searchOpen) return undefined;
        const timer = setTimeout(() => setSearchQuery(searchInput), ECHO_CONFIG.TIMING.SEARCH_DEBOUNCE);
        return () => clearTimeout(timer);
    }, [searchInput, searchOpen]);

    useEffect(() => {
        if (!searchOpen) return undefined;
        const timer = setTimeout(() => searchInputRef.current?.focus(), 50);
        return () => clearTimeout(timer);
    }, [searchOpen]);

    // 全局搜索：只搜索已经打开（turns 已加载）的会话，不触发批量拉取
    useEffect(() => {
        let cancelled = false;
        const q = searchQuery;

        (async () => {
            await Promise.resolve(); // 让 setState 脱离 effect 的同步执行阶段
            if (!searchOpen || scope !== 'all' || !q.trim()) {
                if (!cancelled) {
                    setGlobalGroups([]);
                    setGlobalNotLoaded(0);
                    setGlobalTruncated(false);
                }
                return;
            }

            const qLower = q.toLowerCase();
            const cap = ECHO_CONFIG.SEARCH.MAX_GLOBAL_RESULTS;
            const groupsResult = [];
            let notLoaded = 0;
            let total = 0;
            let truncated = false;

            outer: for (const sess of sessions) {
                if (!Array.isArray(sess.turns)) {
                    notLoaded += 1;
                    continue;
                }

                // 每条 turns 的小写全文只构建一次（WeakMap 按 turns 身份缓存）
                const haystacks = getTurnHaystacks(sess.turns);
                const items = [];

                for (let turnIndex = 0; turnIndex < sess.turns.length; turnIndex += 1) {
                    if (!haystacks[turnIndex]?.includes(qLower)) continue;

                    const turn = sess.turns[turnIndex];
                    const fullText = (turn.messageText || turn.thoughtText || '').replace(/\s+/g, ' ').trim();
                    const pos = fullText.toLowerCase().indexOf(qLower);
                    if (pos < 0) continue;

                    const start = Math.max(0, pos - ECHO_CONFIG.SEARCH.EXCERPT_BEFORE);
                    const end = Math.min(fullText.length, pos + q.length + ECHO_CONFIG.SEARCH.EXCERPT_AFTER);
                    const excerpt =
                        (start > 0 ? '\u2026' : '') +
                        fullText.slice(start, end) +
                        (end < fullText.length ? '\u2026' : '');

                    items.push({
                        turnIndex,
                        role: turn.role,
                        timestamp: turn.timestamp,
                        parts: highlightParts(excerpt, q),
                    });
                    total += 1;

                    if (total >= cap) {
                        truncated = true;
                        break outer;
                    }
                }

                if (items.length > 0) {
                    groupsResult.push({ sessionId: sess.id, sessionName: sess.name, count: items.length, items });
                }
            }

            if (!cancelled) {
                setGlobalGroups(groupsResult);
                setGlobalNotLoaded(notLoaded);
                setGlobalTruncated(truncated);
            }
        })();

        return () => { cancelled = true; };
    }, [searchOpen, scope, searchQuery, sessions]);

    const handleMatchCount = useCallback((count) => {
        setMatches(count);
        setMatchIdx((prev) => (count === 0 ? 0 : Math.min(prev, count - 1)));
    }, []);

    const searchMode = searchOpen && searchQuery.trim() ? (scope === 'all' ? 'global' : 'current') : 'none';

    // 会话内搜索：只统计当前会话内存里的命中（不渲染全部内容）
    const currentMatches = useMemo(() => {
        if (searchMode !== 'current' || !Array.isArray(currentSession?.turns)) return [];
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [];

        // 命中文本按 turns 缓存，输入过程中只做 includes
        const haystacks = getTurnHaystacks(currentSession.turns);
        const result = [];
        for (let i = 0; i < haystacks.length; i += 1) {
            if (haystacks[i].includes(q)) result.push(i);
        }
        return result;
    }, [searchMode, searchQuery, currentSession]);

    const matchTotal = searchMode === 'current' ? currentMatches.length : matches;
    const safeMatchIdx = matchTotal > 0 ? Math.min(matchIdx, matchTotal - 1) : 0;
    const activeTurnIndex = searchMode === 'current' && currentMatches.length > 0
        ? currentMatches[safeMatchIdx]
        : null;

    const moveMatch = useCallback((dir) => {
        if (matchTotal === 0) return;
        const now = Date.now();
        if (now - navThrottleRef.current < ECHO_CONFIG.TIMING.NAVIGATE_THROTTLE) return;
        navThrottleRef.current = now;
        setMatchIdx((prev) => {
            const base = Math.min(prev, matchTotal - 1);
            return dir > 0 ? (base + 1) % matchTotal : (base - 1 + matchTotal) % matchTotal;
        });
    }, [matchTotal]);

    const toggleScope = useCallback(() => {
        setScope((prev) => (prev === 'all' ? 'current' : 'all'));
        setMatchIdx(0);
    }, []);

    const goHome = useCallback(() => {
        closeSearch();
        selectSession(null);
    }, [closeSearch, selectSession]);

    const handleSelectSession = useCallback((id) => {
        selectSession(id);
        setMatchIdx(0);
        if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
    }, [selectSession]);

    const closeSidebar = useCallback(() => setSidebarOpen(false), []);


    // ── 导入 / 图片入口 ──────────────────────────────────────────
    const openImport = useCallback(() => {
        fileInputRef.current?.click();
    }, []);

    const handleFileChosen = useCallback((event) => {
        // 先把 FileList 拷贝成数组：input.value = '' 会把 FileList 清空
        const files = Array.from(event.target.files || []);
        event.target.value = '';
        if (files.length > 0) importFiles(files);
    }, [importFiles]);

    const handleInsertImage = useCallback((turnIndex) => {
        pendingImageTurnRef.current = turnIndex;
        imageInputRef.current?.click();
    }, []);

    const handleImageChosen = useCallback((event) => {
        const file = event.target.files?.[0] || null;
        event.target.value = '';
        const turnIndex = pendingImageTurnRef.current;
        pendingImageTurnRef.current = null;
        if (file && turnIndex !== null) insertImage(turnIndex, file);
    }, [insertImage]);

    // ── 导出（所有格式都只导出当前打开的会话）─────────────────────
    const handleExport = useCallback((format) => {
        setExportOpen(false);

        const session = sessions.find((s) => s.id === currentId);
        if (!session) {
            window.alert('请先打开一个会话再导出');
            return;
        }
        if (!Array.isArray(session.turns)) {
            showToast('⚠️ 该会话正文尚未加载，请稍候再试', 4000);
            return;
        }

        // 尚未落库的 System Prompt（<800ms）从 draft ref 取，保证导出内容最新
        const draftInstruction = systemDraftRef.current.get(session.id);
        const exportSession = draftInstruction !== undefined
            ? { ...session, systemInstruction: draftInstruction }
            : session;

        const date = new Date().toISOString().slice(0, 10);
        const fname = sanitizeFilename(session.name);

        if (format === 'html') {
            const sizeMB = estimateExportSizeMB([exportSession]);
            if (sizeMB > 20 && !window.confirm(`预估导出文件约 ${sizeMB.toFixed(0)} MB，继续吗？`)) return;
            downloadFile(
                buildStandaloneHtml({ sessions: [exportSession], currentSessionId: session.id }),
                `${fname}-${date}.html`,
                'text/html'
            );
            return;
        }

        if (format === 'user-md') {
            downloadFile(toUserMarkdown(exportSession), `${fname}-UserMessages-${date}.md`, 'text/plain');
            return;
        }

        if (format === 'markdown') downloadFile(toMarkdown(exportSession), `${fname}.md`, 'text/plain');
        else if (format === 'txt') downloadFile(toTXT(exportSession), `${fname}.txt`, 'text/plain');
    }, [sessions, currentId, showToast]);

    // ── 整库备份：manifest.json + sessions/<id>.json 打包成 ZIP ──────────
    const handleBackup = useCallback(async () => {
        const result = await backupAll();
        if (!result) return;
        const date = new Date().toISOString().slice(0, 10);
        try {
            const bytes = buildBackupZip(result);
            downloadZip(bytes, `Gemini-Echo-Backup-${date}.zip`);
            showToast(`🗂️ 备份完成：${Object.keys(result.files).length} 个会话文件`, 4000);
        } catch (err) {
            console.error('[Echo] 备份打包失败:', err);
            showToast('⚠️ 备份打包失败：' + (err?.message || err), 5000);
        }
    }, [backupAll, showToast]);

    const handleGlobalSelect = useCallback((sessionId, turnIndex) => {
        closeSearch();
        selectSession(sessionId);
        setJump({ sessionId, turnIndex, nonce: Date.now() });
    }, [closeSearch, selectSession]);

    const handleInternalDragChange = useCallback((value) => {
        internalDragRef.current = value;
        if (!value) setDragActive(false);
    }, []);

    const handleSystemDraft = useCallback((id, value) => {
        // 只写入 ref：不触发 React 重渲染，避免逐字编辑时重建会话列表
        systemDraftRef.current.set(id, value);
    }, []);

    const handleSystemCommit = useCallback((id, value) => {
        // 保留最新值在 draft ref 里：导出/备份即使发生在 React 重渲染前也能拿到最新文本
        systemDraftRef.current.set(id, value);
        patchSessionLocal(id, { systemInstruction: value });
        persistSessionPatch(id, { systemInstruction: value }, { errorToast: '⚠️ System Prompt 云端同步失败' });
    }, [patchSessionLocal, persistSessionPatch]);

    // ── 全局文件拖拽导入（内部拖拽时让位给侧栏 / 主页排序）──────────
    useEffect(() => {
        let counter = 0;

        // 只对"从外部拖入的文件"生效；页面内拖动（侧栏/主页排序）不带 Files
        const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

        const onDragEnter = (e) => {
            if (internalDragRef.current || !hasFiles(e)) return;
            e.preventDefault();
            counter += 1;
            setDragActive(true);
        };
        const onDragLeave = (e) => {
            if (internalDragRef.current || !hasFiles(e)) return;
            counter -= 1;
            if (counter <= 0) {
                counter = 0;
                setDragActive(false);
            }
        };
        const onDragOver = (e) => {
            if (!internalDragRef.current && hasFiles(e)) e.preventDefault();
        };
        const onDrop = (e) => {
            if (internalDragRef.current) return;
            e.preventDefault();
            counter = 0;
            setDragActive(false);
            if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files);
        };
        document.addEventListener('dragenter', onDragEnter);
        document.addEventListener('dragleave', onDragLeave);
        document.addEventListener('dragover', onDragOver);
        document.addEventListener('drop', onDrop);
        return () => {
            document.removeEventListener('dragenter', onDragEnter);
            document.removeEventListener('dragleave', onDragLeave);
            document.removeEventListener('dragover', onDragOver);
            document.removeEventListener('drop', onDrop);
        };
    }, [importFiles]);

    // ── 导出菜单：点击其它位置关闭 ────────────────────────────────
    useEffect(() => {
        if (!exportOpen) return undefined;
        const onDocClick = () => setExportOpen(false);
        document.addEventListener('click', onDocClick);
        return () => document.removeEventListener('click', onDocClick);
    }, [exportOpen]);

    // ── 全局快捷键：Esc / Ctrl+F / Home / End ─────────────────────
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (lightbox) { setLightbox(null); return; }
                if (searchOpen) { closeSearch(); return; }
            }
            if ((e.metaKey || e.ctrlKey) && (e.key === 'f' || e.key === 'F')) {
                e.preventDefault();
                if (!searchOpen) openSearch();
                else searchInputRef.current?.focus();
            }
            if (e.key === 'Home' || e.key === 'End') {
                const tag = document.activeElement?.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;
                e.preventDefault();
                if (e.key === 'End') chatRef.current?.scrollToBottom();
                else chatRef.current?.scrollToTop();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [lightbox, searchOpen, closeSearch, openSearch]);

    return (
        <div className={`echo-root${dark ? ' echo-dark' : ''}`}>
            <EchoHeader
                title={currentSession?.name || 'Gemini Echo'}
                dark={dark}
                sync={sync}
                onGoHome={goHome}
                onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                onToggleSearch={() => (searchOpen ? closeSearch() : openSearch())}
                onToggleExport={() => setExportOpen((prev) => !prev)}
                onScrollTop={() => chatRef.current?.scrollToTop()}
                onScrollBottom={() => chatRef.current?.scrollToBottom()}
                onImport={openImport}
                onBackup={handleBackup}
                onToggleTheme={toggleTheme}
            />

            <div className="main-wrapper">
                <SessionSidebar
                    open={sidebarOpen}
                    onClose={closeSidebar}
                    groups={groups}
                    sessions={sessions}
                    currentId={currentId}
                    onSelect={handleSelectSession}
                    onRename={renameSession}
                    onDelete={deleteSession}
                    onCreateGroup={createGroup}
                    onCreateFolder={createFolder}
                    onRenameGroup={renameGroup}
                    onDeleteGroup={deleteGroup}
                    onDeleteFolder={deleteFolder}
                    onToggleGroup={toggleGroupCollapsed}
                    onMoveSession={moveSession}
                    onAssignGroup={assignGroup}
                    onAssignGroupToFolder={assignGroupToFolder}
                    onRemoveGroupFromFolder={removeGroupFromFolder}
                    onMoveGroup={moveGroup}
                    onMoveFolder={moveFolder}
                    onInternalDragChange={handleInternalDragChange}
                />

                <div className="content-column">
                    <SearchBar
                        open={searchOpen}
                        inputRef={searchInputRef}
                        value={searchInput}
                        count={matchTotal}
                        index={safeMatchIdx}
                        scope={scope}
                        onChange={(value) => {
                            setSearchInput(value);
                            setMatchIdx(0);
                        }}
                        onToggleScope={toggleScope}
                        onPrev={() => moveMatch(-1)}
                        onNext={() => moveMatch(1)}
                        onSubmit={() => moveMatch(1)}
                        onClose={closeSearch}
                    />

                    <ChatView
                        ref={chatRef}
                        session={currentSession}
                        turns={currentSession?.turns ?? null}
                        turnsLoading={turnsLoading}
                        sessions={sessions}
                        groups={groups}
                        initialLoading={!loaded}
                        searchMode={searchMode}
                        searchQuery={searchQuery}
                        searchIdx={matchIdx}
                        activeTurnIndex={activeTurnIndex}
                        globalGroups={globalGroups}
                        globalNotLoaded={globalNotLoaded}
                        globalTruncated={globalTruncated}
                        jump={jump}
                        onMatchCount={handleMatchCount}
                        onOpenLightbox={setLightbox}
                        onInsertImage={handleInsertImage}
                        onDeleteImage={deleteImage}
                        onSystemDraft={handleSystemDraft}
                        onSystemCommit={handleSystemCommit}
                        onGlobalSelect={handleGlobalSelect}
                        onSelectSession={handleSelectSession}
                        onMoveSession={moveSession}
                        onAssignGroup={assignGroup}
                        onInternalDragChange={handleInternalDragChange}
                        onImport={openImport}
                    />
                </div>
            </div>

            <ExportMenu open={exportOpen} onExport={handleExport} />
            <Toast toast={toast} />
            <ImageLightbox src={lightbox} onClose={() => setLightbox(null)} />

            <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChosen}
            />
            <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleImageChosen}
            />

            <div className={`drag-overlay${dragActive ? ' active' : ''}`}>
                <div className="drag-overlay-label">松开以导入对话文件</div>
            </div>
        </div>
    );
}




