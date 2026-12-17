import {
    forwardRef,
    memo,
    useCallback,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import MessageBubble from './MessageBubble.jsx';
import SystemInstructionPanel from './SystemInstructionPanel.jsx';
import SessionsHome from './SessionsHome.jsx';
import { ECHO_CONFIG } from '../constants.js';
import { formatTime } from '../utils/format.js';

function GlobalResults({ groups, onSelect, notLoadedCount = 0, truncated = false }) {
    const notes = (
        <>
            {truncated ? (
                <div className="global-search-note">
                    结果较多，仅显示前 {ECHO_CONFIG.SEARCH.MAX_GLOBAL_RESULTS} 条；请缩小关键词范围。
                </div>
            ) : null}
            {notLoadedCount > 0 ? (
                <div className="global-search-note">
                    ⚠️ 还有 {notLoadedCount} 个会话尚未打开，未参与搜索；打开后再搜索即可覆盖。
                </div>
            ) : null}
        </>
    );

    if (!groups || groups.length === 0) {
        return (
            <div className="global-results-wrapper">
                <div className="global-empty">没有找到相关内容</div>
                {notes}
            </div>
        );
    }
    return (
        <div className="global-results-wrapper">
            {groups.map((group) => (
                <div key={group.sessionId}>
                    <div className="global-session-hdr">📁 {group.sessionName}（{group.count} 条）</div>
                    {group.items.map((item) => (
                        <div
                            key={`${group.sessionId}-${item.turnIndex}`}
                            className="global-result-item"
                            role="presentation"
                            onClick={() => onSelect(group.sessionId, item.turnIndex)}
                        >
                            <div className="global-result-role">
                                {String(item.role || 'model').toUpperCase()}
                                {item.timestamp ? `  ${formatTime(item.timestamp)}` : ''}
                            </div>
                            <div className="global-result-excerpt">
                                {item.parts.map((part, i) => (part.match
                                    ? <mark key={`${item.turnIndex}-${i}`}>{part.text}</mark>
                                    : <span key={`${item.turnIndex}-${i}`}>{part.text}</span>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ))}
            {notes}
        </div>
    );
}

/**
 * 聊天视图：虚拟滚动（@tanstack/react-virtual）+ 会话内搜索高亮 +
 * 全局搜索结果 + System Instructions 面板。
 *
 * session 为空时展示“会话主页”（按分组列出的纯文字目录）。
 */
const ChatView = forwardRef(function ChatView({
    session,
    turns,
    turnsLoading,
    sessions,
    groups,
    initialLoading,
    searchMode,
    searchQuery,
    searchIdx,
    activeTurnIndex,
    globalGroups,
    globalNotLoaded,
    globalTruncated,
    jump,
    onMatchCount,
    onOpenLightbox,
    onInsertImage,
    onDeleteImage,
    onSystemDraft,
    onSystemCommit,
    onGlobalSelect,
    onSelectSession,
    onMoveSession,
    onAssignGroup,
    onInternalDragChange,
    onImport,
}, ref) {
    const scrollRef = useRef(null);
    const siPanelRef = useRef(null);
    const [siHeight, setSiHeight] = useState(0);
    const [openThoughts, setOpenThoughts] = useState(() => new Set());
    const thoughtStoreRef = useRef(new Map());
    const prevSessionRef = useRef(null);
    const scrollPositionsRef = useRef(new Map());
    const activeSessionRef = useRef(null);
    const preSearchScrollRef = useRef(0);
    const prevModeRef = useRef('none');
    const handledJumpRef = useRef(null);
    const onMatchCountRef = useRef(onMatchCount);

    useEffect(() => {
        onMatchCountRef.current = onMatchCount;
    }, [onMatchCount]);

    const visibleTurns = useMemo(() => {
        if (!Array.isArray(turns)) return [];
        const list = [];
        turns.forEach((turn, index) => {
            if ((turn.messageText || '').trim() || (turn.thoughtText || '').trim()) {
                list.push({ turn, index });
            }
        });
        return list;
    }, [turns]);

    const sessionId = session?.id ?? '';

    // 缓存键必须带上会话 id：否则切换会话时，旧会话在同一 index 上测出的高度
    // 会被新会话复用，造成长消息互相重叠（user/model 文字重影）。
    const getItemKey = useCallback(
        (index) => {
            const item = visibleTurns[index];
            return item ? `${sessionId}:${item.index}` : index;
        },
        [visibleTurns, sessionId]
    );

    const virtualizer = useVirtualizer({
        count: visibleTurns.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => ECHO_CONFIG.SCROLL.EST_ITEM_HEIGHT,
        overscan: ECHO_CONFIG.SCROLL.OVERSCAN,
        scrollMargin: siHeight,
        getItemKey,
    });

    // System Instructions 面板高度：作为虚拟列表的 scrollMargin
    useLayoutEffect(() => {
        const el = siPanelRef.current;
        if (!el) {
            setSiHeight(0);
            return undefined;
        }
        const measure = () => setSiHeight(el.offsetHeight);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [session?.id, turnsLoading]);

    // 关于高度 / 内容变化后的重新测量：
    // 不要在这里无条件调用 virtualizer.measure()。它会清空已测量的高度，
    // 而屏幕上已挂载的消息不会再次触发 ResizeObserver，结果所有条目都退回
    // estimateSize（260px），长消息就会和相邻消息重叠。
    // 现在每条消息的缓存键包含会话 id，切换会话时节点会重新挂载并自动测量；
    // 内容高度变化则由 measureElement 上的 ResizeObserver 负责。

    // 每条会话的 Thoughts 展开状态（切换会话后仍然保持）
    useEffect(() => {
        const id = session?.id ?? null;
        if (id === prevSessionRef.current) return;
        if (prevSessionRef.current) thoughtStoreRef.current.set(prevSessionRef.current, openThoughts);
        prevSessionRef.current = id;
        setOpenThoughts(new Set(id ? thoughtStoreRef.current.get(id) || [] : []));
    }, [session?.id, openThoughts]);

    const handleScroll = useCallback(() => {
        const el = scrollRef.current;
        if (!el || !activeSessionRef.current) return;
        scrollPositionsRef.current.set(activeSessionRef.current, el.scrollTop);
    }, []);

    // 会话切换：记住/恢复滚动位置
    useEffect(() => {
        activeSessionRef.current = session?.id ?? null;
        const el = scrollRef.current;
        if (!el) return undefined;
        const target = scrollPositionsRef.current.get(session?.id) || 0;
        const raf = requestAnimationFrame(() => {
            if (scrollRef.current) scrollRef.current.scrollTop = target;
        });
        return () => cancelAnimationFrame(raf);
    }, [session?.id, turns]);

    // 进入/退出搜索：记住并恢复聊天区滚动位置
    useEffect(() => {
        const el = scrollRef.current;
        const prevMode = prevModeRef.current;
        prevModeRef.current = searchMode;
        if (!el) return undefined;
        if (searchMode !== 'none' && prevMode === 'none') {
            preSearchScrollRef.current = el.scrollTop;
            return undefined;
        }
        if (searchMode === 'none' && prevMode !== 'none') {
            const target = preSearchScrollRef.current;
            const raf = requestAnimationFrame(() => {
                if (scrollRef.current) scrollRef.current.scrollTop = target;
            });
            return () => cancelAnimationFrame(raf);
        }
        return undefined;
    }, [searchMode]);

    const toggleThought = useCallback((index) => {
        setOpenThoughts((prev) => {
            const next = new Set(prev);
            if (next.has(index)) next.delete(index);
            else next.add(index);
            const id = prevSessionRef.current;
            if (id) thoughtStoreRef.current.set(id, next);
            return next;
        });
    }, []);

    // 全局搜索：命中项都在结果列表里，统计 <mark> 并定位当前项
    useEffect(() => {
        if (searchMode !== 'global') return undefined;
        const container = scrollRef.current;
        if (!container) {
            onMatchCountRef.current?.(0);
            return undefined;
        }
        const marks = Array.from(container.querySelectorAll('mark'));
        onMatchCountRef.current?.(marks.length);
        marks.forEach((mark) => mark.classList.remove('current'));
        let target = null;
        if (marks.length > 0) {
            target = marks[Math.min(Math.max(searchIdx, 0), marks.length - 1)];
            target.classList.add('current');
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return () => {
            if (target) target.classList.remove('current');
        };
    }, [searchMode, searchIdx, searchQuery, globalGroups]);

    // 会话内搜索：不做全量渲染，直接把虚拟列表滚到命中的那条消息再高亮
    useEffect(() => {
        if (searchMode !== 'current' || activeTurnIndex == null) return undefined;
        const visibleIndex = visibleTurns.findIndex((v) => v.index === activeTurnIndex);
        if (visibleIndex >= 0) virtualizer.scrollToIndex(visibleIndex, { align: 'center' });
        const raf = requestAnimationFrame(() => {
            const el = document.getElementById(`msg-${activeTurnIndex}`);
            if (!el) return;
            el.querySelectorAll('mark').forEach((mark) => mark.classList.remove('current'));
            const first = el.querySelector('mark');
            if (first) first.classList.add('current');
        });
        return () => cancelAnimationFrame(raf);
    }, [searchMode, activeTurnIndex, searchQuery, visibleTurns, virtualizer]);

    // 从全局搜索结果跳到某条消息（同一个 jump 只处理一次）
    useEffect(() => {
        if (!jump || handledJumpRef.current === jump.nonce) return undefined;
        if (!session || session.id !== jump.sessionId || !Array.isArray(turns)) return undefined;
        handledJumpRef.current = jump.nonce;
        const raf = requestAnimationFrame(() => {
            const el = document.getElementById(`msg-${jump.turnIndex}`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            const visibleIndex = visibleTurns.findIndex((v) => v.index === jump.turnIndex);
            if (visibleIndex >= 0) virtualizer.scrollToIndex(visibleIndex, { align: 'center' });
        });
        return () => cancelAnimationFrame(raf);
    }, [jump, session, turns, visibleTurns, virtualizer]);

    useImperativeHandle(ref, () => ({
        scrollToTop() {
            const el = scrollRef.current;
            if (el) el.scrollTop = 0;
        },
        scrollToBottom() {
            const el = scrollRef.current;
            if (!el) return;
            if (visibleTurns.length > 0) {
                virtualizer.scrollToIndex(visibleTurns.length - 1, { align: 'end' });
            }
            requestAnimationFrame(() => {
                if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            });
        },
        scrollToTurnIndex(turnIndex) {
            const visibleIndex = visibleTurns.findIndex((v) => v.index === turnIndex);
            if (visibleIndex >= 0) virtualizer.scrollToIndex(visibleIndex, { align: 'center' });
        },
    }), [visibleTurns, virtualizer]);

    return (
        <div className="chat-container" ref={scrollRef} onScroll={handleScroll}>
            {searchMode === 'global' ? (
                <GlobalResults
                    groups={globalGroups}
                    onSelect={onGlobalSelect}
                    notLoadedCount={globalNotLoaded}
                    truncated={globalTruncated}
                />
            ) : !session ? (
                initialLoading ? (
                    <div className="empty-state-wrapper">
                        <div className="empty-state empty-state--loading">
                            <svg className="empty-icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" /></svg>
                            <div className="empty-text-main empty-text-main--small">会话列表加载中…</div>
                        </div>
                    </div>
                ) : sessions.length > 0 ? (
                    <SessionsHome
                        sessions={sessions}
                        groups={groups}
                        onSelect={onSelectSession}
                        onMoveSession={onMoveSession}
                        onAssignGroup={onAssignGroup}
                        onInternalDragChange={onInternalDragChange}
                    />
                ) : (
                    <div className="empty-state-wrapper">
                        <div
                            className="empty-state"
                            role="presentation"
                            onClick={onImport}
                            title="导入 Gemini 导出的聊天记录"
                        >
                            <svg className="empty-icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-5.5-2.5l7.51-3.22-3.22-7.51-7.51 3.22 3.22 7.51z" /></svg>
                            <div className="empty-text-main">Context Window: Infinite.<br />Memory: Ready.</div>
                            <div className="empty-text-sub">(请投喂你的聊天记录。)</div>
                        </div>
                    </div>
                )
            ) : (
                <>
                    <div ref={siPanelRef}>
                        <SystemInstructionPanel
                            key={session.id}
                            session={session}
                            onDraft={onSystemDraft}
                            onCommit={onSystemCommit}
                        />
                    </div>

                    {turnsLoading || turns === null ? (
                        <div className="empty-state-wrapper">
                            <div className="empty-state empty-state--loading">
                                <svg className="empty-icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" /></svg>
                                <div className="empty-text-main empty-text-main--small">{session.name || '加载中'}</div>
                                <div className="empty-text-sub">正在从云端加载对话内容…</div>
                            </div>
                        </div>
                    ) : (
                        <div
                            style={{
                                position: 'relative',
                                width: '100%',
                                height: virtualizer.getTotalSize(),
                            }}
                        >
                            {virtualizer.getVirtualItems().map((virtualItem) => {
                                const item = visibleTurns[virtualItem.index];
                                if (!item) return null;
                                return (
                                    <div
                                        key={virtualItem.key}
                                        data-index={virtualItem.index}
                                        ref={virtualizer.measureElement}
                                        style={{
                                            position: 'absolute',
                                            top: 0,
                                            left: 0,
                                            width: '100%',
                                            transform: `translateY(${virtualItem.start - siHeight}px)`,
                                        }}
                                    >
                                        <MessageBubble
                                            turn={item.turn}
                                            index={item.index}
                                            thoughtOpen={openThoughts.has(item.index)}
                                            searchQuery={searchMode === 'current' ? searchQuery : ''}
                                            onToggleThought={toggleThought}
                                            onInsertImage={onInsertImage}
                                            onDeleteImage={onDeleteImage}
                                            onOpenLightbox={onOpenLightbox}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}
        </div>
    );
});

export default memo(ChatView);


