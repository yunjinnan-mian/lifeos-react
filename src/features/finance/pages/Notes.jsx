// ============================================================
// Finance Pro — Notes 备忘录 · 倒序时间流
// ------------------------------------------------------------
// 为什么这样改：
// 1. 旧实现按日期升序，最新内容永远在最底部，内容一多就要长距离下滑。
//    改为倒序后，最近一次有内容的日期直接出现在首屏，不需要滚动。
// 2. 「今天」输入区只在今天还没有内容时出现（外观与普通日期块一致），
//    紧跟最新内容块之后；当天已有内容时直接编辑当天块，不重复给输入框。
// 3. 右侧时间轴同步倒序，滚动时高亮当前日期；今天还没写过时在顶部保留
//    一个可点击的"今天"幽灵点，点击直接聚焦今天输入区。
// 4. 落库改为字段级 merge（只写 memoBlocks），立即 / 防抖两条路径，并在
//    卸载时冲刷未落库的编辑；清空某个日期正文即删除该空块。
// 5. 打字时不再先把 textarea 高度归零：否则列表底部编辑时页面总高度每键
//    缩短一次，浏览器会夹取 scrollTop / 做锚定补偿，表现为"每输入一个字
//    就往下跳一下"。只有内容变短或窗口尺寸变化时才归零重测。
// 6. 首屏加载时 Tailwind / 字体 / 布局可能还没稳定，layout effect 量到的
//    高度是临时的（表现为最后一行下半部分被裁掉，点进输入框才恢复）。
//    挂载后补量一次，并在字体就绪、textarea 自身宽度变化（侧栏折叠、
//    滚动条出现、样式后注入）时重新量高。
// ============================================================

import { useState, useCallback, useRef, memo, useMemo, useEffect, useLayoutEffect } from 'react';
import { useFinance } from '../index';

const SAVE_DEBOUNCE = 1200;   // 历史块打字过程中的落库防抖
const ACTIVE_LINE   = 140;    // 侧栏高亮判定线（距视口顶部 px）

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * 解析 'YYYY.MM.DD' / 'YYYY-MM-DD'。
 * 不经过 Date：'YYYY-MM-DD' 会被当作 UTC 零点，按本地时区取值可能差一天。
 */
function parseNoteDate(dateStr) {
    const parts = String(dateStr || '').replace(/\./g, '-').split('-');
    const y = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    const d = Number(parts[2]) || 0;
    return { y, m, d, key: y * 10000 + m * 100 + d };
}

function formatTodayKey() {
    const now = new Date();
    return `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
}

// ════════════════════════════════════════════════════════════
// AutoResizeTextarea — 打字 / 外部追加后自动拉长，无原生滚动条
// 高度必须在 value 变化后重算：输入区提交后会被清空，历史块也可能被
// 追加内容，只在挂载时量一次会残留过高或过矮的高度。
//
// 关键：内容变长（打字）时不要先把 height 归零。
// 归零会让元素瞬间塌成一行，列表底部编辑时页面高度随之缩短，浏览器会
// 夹取 scrollTop / 做滚动锚定补偿，表现就是"每输入一个字就跳一下"。
// textarea 的 scrollHeight 本身就是完整内容高度，直接读即可；只有内容
// 变短或强制重排（窗口尺寸变化）时才需要归零重新测量。
// ════════════════════════════════════════════════════════════
const AutoResizeTextarea = memo(function AutoResizeTextarea({
    value, onChange, onBlur, onKeyDown, placeholder, inputRef, measureTick = 0, className = '',
}) {
    const innerRef = useRef(null);
    const lastValueRef = useRef(value);
    const lastTickRef = useRef(measureTick);
    const firstMeasureRef = useRef(true);

    // 统一的量高入口：force=true 时先把 height 归零再量（内容变短 / 外部
    // 布局变化）。归零会短暂改变页面总高度，量完在同一同步块里还原滚动位置。
    const measureHeight = useCallback((force) => {
        const el = innerRef.current;
        if (!el) return;

        // 滚动容器由 DOM 自身向上找：归零测量会短暂改变页面总高度，需要
        // 在同一帧内测完还原 scrollTop，避免浏览器夹取造成的可见跳动。
        const scroller = force ? el.closest('[data-notes-scroll]') : null;
        const savedTop  = scroller ? scroller.scrollTop : null;

        if (force) el.style.height = 'auto';
        const nextHeight = el.scrollHeight;
        if (force || Math.round(el.offsetHeight) !== Math.round(nextHeight)) {
            el.style.height = `${nextHeight}px`;
        }
        if (savedTop != null && scroller && scroller.scrollTop !== savedTop) {
            scroller.scrollTop = savedTop;
        }
    }, []);

    useLayoutEffect(() => {
        const el = innerRef.current;
        if (!el) return;

        const forced  = measureTick !== lastTickRef.current;
        const shorter = value.length < lastValueRef.current;
        const first   = firstMeasureRef.current;
        lastTickRef.current = measureTick;
        lastValueRef.current = value;
        firstMeasureRef.current = false;

        // 首次挂载时也归零重测：此时继承的可能是 rows=1 的默认高度，或
        // 上一轮样式未稳定时留下的高度。挂载阶段归零不会打断输入。
        measureHeight(first || forced || shorter);
    }, [value, measureTick, measureHeight]);

    // 挂载后补量：首帧 layout effect 可能早于 Tailwind / 字体 / 布局稳定，
    // 读到的 scrollHeight 是临时值。双 rAF 保证浏览器完成一次真正绘制后再量。
    useEffect(() => {
        let raf1 = 0;
        let raf2 = 0;
        raf1 = requestAnimationFrame(() => {
            raf1 = 0;
            raf2 = requestAnimationFrame(() => {
                raf2 = 0;
                measureHeight(true);
            });
        });
        return () => {
            if (raf1) cancelAnimationFrame(raf1);
            if (raf2) cancelAnimationFrame(raf2);
        };
    }, [measureHeight]);

    // 字体就绪后再量：字体度量变化会改变换行，旧高度会裁掉最后一行。
    useEffect(() => {
        if (!document.fonts || !document.fonts.ready) return undefined;
        let cancelled = false;
        document.fonts.ready.then(() => {
            if (!cancelled) measureHeight(true);
        });
        return () => { cancelled = true; };
    }, [measureHeight]);

    // 监听 textarea 自身宽度：侧栏折叠 / 滚动条出现 / 样式后注入都会让
    // 文本重新换行，而 window.innerWidth 不一定变化（measureTick 抓不到）。
    // 只在宽度真正变化时重测；自身高度变化触发 observer 时直接忽略。
    useEffect(() => {
        const el = innerRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        let lastWidth = el.clientWidth;
        let raf = 0;
        const observer = new ResizeObserver(() => {
            const width = el.clientWidth;
            if (Math.abs(width - lastWidth) < 0.5) return;
            lastWidth = width;
            if (raf) return;
            raf = requestAnimationFrame(() => {
                raf = 0;
                measureHeight(true);
            });
        });
        observer.observe(el);
        return () => {
            observer.disconnect();
            if (raf) cancelAnimationFrame(raf);
        };
    }, [measureHeight]);

    // 用回调 ref 同时满足"内部量高"和"外部聚焦"两个需求，避免 forwardRef 包装
    const setRef = useCallback((el) => {
        innerRef.current = el;
        if (inputRef) inputRef.current = el;
    }, [inputRef]);

    return (
        <textarea
            ref={setRef}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={1}
            spellCheck={false}
            className={`w-full bg-transparent border-none resize-none outline-none focus:ring-0 p-0 text-sm leading-relaxed text-on-surface-variant focus:text-primary transition-colors overflow-hidden placeholder:text-outline-variant ${className}`}
        />
    );
});

// ════════════════════════════════════════════════════════════
// NoteBlock — 单个日期块（正文仍可继续编辑）
// 抽成独立 memo 组件：在"今天"输入区打字时不会连带重渲染全部历史块，
// 内容多时这是主要的热路径。
// ════════════════════════════════════════════════════════════
const NoteBlock = memo(function NoteBlock({ date, text, isToday, onChange, onBlur, measureTick }) {
    return (
        <div
            id={`block-${date}`}
            data-note-date={date}
            style={{ scrollMarginTop: 12 }}
            className="mb-8 border-0 border-b-[1px] border-solid border-surface-variant pb-8"
        >
            <div className={`text-[11px] font-mono-num font-bold mb-3 ${isToday ? 'text-primary' : 'text-outline'}`}>
                {date}
                {isToday && (
                    <span className="ml-2 text-[9px] font-semibold tracking-widest uppercase text-secondary">today</span>
                )}
            </div>
            <AutoResizeTextarea
                value={text}
                onChange={(e) => onChange(date, e.target.value)}
                onBlur={(e) => onBlur(date, e.target.value)}
                measureTick={measureTick}
            />
        </div>
    );
});

// ════════════════════════════════════════════════════════════
// Notes — 主组件
// ════════════════════════════════════════════════════════════
const Notes = memo(function Notes() {
    const { data, updateData, saveMemoBlocks } = useFinance();

    const blocks = useMemo(() => data.memoBlocks || [], [data.memoBlocks]);

    // 倒序：最近日期在最上（日期补零，按数值 key 倒排即可）
    const sortedBlocks = useMemo(
        () => [...blocks].sort((a, b) => parseNoteDate(b.date).key - parseNoteDate(a.date).key),
        [blocks]
    );

    // "今天"在页面长时间开着时会跨过午夜，所以跟随窗口聚焦 / 可见性重新校准，
    // 避免第二天继续把内容写进昨天的块。
    const [todayStr, setTodayStr] = useState(() => formatTodayKey());
    useEffect(() => {
        const syncToday = () => setTodayStr(prev => {
            const next = formatTodayKey();
            return next === prev ? prev : next;
        });
        window.addEventListener('focus', syncToday);
        document.addEventListener('visibilitychange', syncToday);
        return () => {
            window.removeEventListener('focus', syncToday);
            document.removeEventListener('visibilitychange', syncToday);
        };
    }, []);

    const todayBlock = useMemo(() => blocks.find(b => b.date === todayStr), [blocks, todayStr]);
    const hasToday   = !!todayBlock;

    // ── 落库：只写 memoBlocks 一个字段 ───────────────────────
    // 不能再用 saveData 整包写 config：备忘录是高频自动保存，整包写入会把
    // 渲染期的 acc / rules / cats / subs 快照一起覆盖回云端。
    const saveMemoRef = useRef(saveMemoBlocks);
    useEffect(() => { saveMemoRef.current = saveMemoBlocks; }, [saveMemoBlocks]);

    const timerRef   = useRef(null);
    const pendingRef = useRef(null);

    const flushSave = useCallback(() => {
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        const nextBlocks = pendingRef.current;
        if (!nextBlocks) return;
        pendingRef.current = null;
        saveMemoRef.current(nextBlocks);
    }, []);

    const scheduleSave = useCallback((nextBlocks) => {
        pendingRef.current = nextBlocks;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            timerRef.current = null;
            const pending = pendingRef.current;
            pendingRef.current = null;
            if (pending) saveMemoRef.current(pending);
        }, SAVE_DEBOUNCE);
    }, []);

    // 防抖窗口内切页 / 卸载时把编辑冲刷掉，避免丢掉最后一段输入
    useEffect(() => () => {
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) saveMemoRef.current(pending);
    }, []);

    // 编辑区块时同步推进这份 ref：连续输入 / 输入法组合事件可能在同一帧内
    // 触发多次 onChange，若等到 effect 才更新，会基于上一帧数组重建，造成
    // 受控 value 回退、光标跳到末尾。编辑回调也因此保持稳定引用，不会把
    // 所有 NoteBlock 的 memo 打穿。
    const blocksRef = useRef(blocks);
    useEffect(() => { blocksRef.current = blocks; }, [blocks]);

    // 窗口尺寸变化会改变换行，需要让所有 textarea 重新量高，否则文本被裁切。
    // 只在宽度变化时重测：移动端地址栏 / 软键盘引起的高度抖动不影响换行，
    // 每次都重测会打断输入。
    const [measureTick, setMeasureTick] = useState(0);
    useEffect(() => {
        let raf = 0;
        let lastWidth = window.innerWidth;
        const handleResize = () => {
            if (window.innerWidth === lastWidth) return;
            lastWidth = window.innerWidth;
            if (raf) return;
            raf = requestAnimationFrame(() => { raf = 0; setMeasureTick(t => t + 1); });
        };
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            if (raf) cancelAnimationFrame(raf);
        };
    }, []);

    // ── 今天输入区 ────────────────────────────────────────────
    const [composerText, setComposerText] = useState('');
    const composerRef = useRef(null);

    const submitComposer = useCallback(() => {
        const text = composerText.trim();
        if (!text) return;

        const currentBlocks = blocksRef.current;
        // 兜底：万一当天已经有块（正常时输入区不会渲染），空行追加以免覆盖
        const nextBlocks = currentBlocks.some(b => b.date === todayStr)
            ? currentBlocks.map(b => {
                if (b.date !== todayStr) return b;
                const prev = (b.text || '').replace(/\s+$/, '');
                return { ...b, text: prev ? `${prev}\n\n${text}` : text };
            })
            : [...currentBlocks, { date: todayStr, text }];

        blocksRef.current = nextBlocks;
        updateData(prev => ({ ...prev, memoBlocks: nextBlocks }));
        pendingRef.current = nextBlocks;
        flushSave();                    // 输入区内容立即落库，不等防抖
        setComposerText('');
    }, [composerText, todayStr, updateData, flushSave]);

    const handleComposerKeyDown = useCallback((e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submitComposer();
        }
    }, [submitComposer]);

    // ── 历史块内联编辑 ────────────────────────────────────────
    const handleBlockChange = useCallback((date, text) => {
        const nextBlocks = blocksRef.current.map(b => b.date === date ? { ...b, text } : b);
        blocksRef.current = nextBlocks;   // 先同步推进，见上方注释
        updateData(prev => ({ ...prev, memoBlocks: nextBlocks }));
        scheduleSave(nextBlocks);
    }, [updateData, scheduleSave]);

    // 清空某一天的正文 = 删除这条记录（此时没有内容可丢）
    const handleBlockBlur = useCallback((date, text) => {
        if (text.trim()) { flushSave(); return; }
        const nextBlocks = blocksRef.current.filter(b => b.date !== date);
        if (nextBlocks.length === blocksRef.current.length) return;
        blocksRef.current = nextBlocks;
        updateData(prev => ({ ...prev, memoBlocks: nextBlocks }));
        pendingRef.current = nextBlocks;
        flushSave();
    }, [updateData, flushSave]);

    // ── 侧栏高亮：用 rAF 节流，避免滚动事件里反复扫 DOM ────────
    const [activeDate, setActiveDate] = useState('');
    const rafRef = useRef(0);

    const handleScroll = useCallback(() => {
        if (rafRef.current) return;
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = 0;
            const nodes = document.querySelectorAll('[data-notes-scroll] [data-note-date]');
            let current = '';
            for (const el of nodes) {
                if (el.getBoundingClientRect().bottom > ACTIVE_LINE) {
                    current = el.dataset.noteDate;
                    break;
                }
            }
            if (current) setActiveDate(current);
        });
    }, []);

    useEffect(() => () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }, []);

    // 高亮：activeDate 可能指向已删除的块，回退到最近一条
    const dateSet = useMemo(() => new Set(sortedBlocks.map(b => b.date)), [sortedBlocks]);
    const activeKey = dateSet.has(activeDate) ? activeDate : (sortedBlocks[0]?.date || '');

    // ── 右侧降噪时间线（倒序：最新在最上）─────────────────────
    // 只依赖"日期序列"而不是 blocks 本身：编辑正文时不会重建时间轴
    const dateKeyList = useMemo(() => sortedBlocks.map(b => b.date).join('|'), [sortedBlocks]);

    const timelineNodes = useMemo(() => {
        let lastYear = null;
        let lastMonth = null;
        const nodes = [];

        const pushDate = (date, isGhost) => {
            const { y, m, d } = parseNoteDate(date);
            if (y !== lastYear) {
                nodes.push(<div key={`y-${y}`} className="text-xs font-bold text-primary mt-4 mb-1">{y}</div>);
                lastYear = y;
                lastMonth = null;
            }
            if (m !== lastMonth) {
                nodes.push(
                    <div key={`m-${y}-${m}`} className="text-[10px] font-semibold text-on-surface-variant ml-2 mt-2 mb-1">
                        {m}月
                    </div>
                );
                lastMonth = m;
            }

            const isActive = !isGhost && date === activeKey;
            const tone = isGhost
                ? 'text-outline-variant hover:text-primary'
                : isActive
                    ? 'text-primary'
                    : 'text-outline hover:text-primary';

            nodes.push(
                <div
                    key={`d-${date}`}
                    className={`flex items-center gap-2 ml-4 mt-1.5 cursor-pointer transition-all duration-300 ${tone}`}
                    title={isGhost ? '今天还没有记录，点击开始写' : `跳到 ${date}`}
                    onClick={() => {
                        const el = document.getElementById(`block-${date}`);
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        else composerRef.current?.focus();   // 今天还没块 → 直接落在输入区
                    }}
                >
                    <div className={`rounded-full transition-all duration-300 ${
                        isGhost
                            ? 'w-1 h-1 bg-outline-variant opacity-40'
                            : isActive
                                ? 'w-2 h-2 bg-primary shadow-[0_0_6px_rgba(24,31,33,0.5)]'
                                : 'w-1 h-1 bg-outline-variant'
                    }`} />
                    <span className={`font-mono-num transition-all duration-300 ${
                        isGhost
                            ? 'text-[9px] opacity-40'
                            : isActive
                                ? 'text-[11px] font-bold'
                                : 'text-[9px]'
                    }`}>
                        {isGhost ? '今天' : `${d}日`}
                    </span>
                </div>
            );
        };

        // 今天还没写过时先放一个幽灵点，时间轴顶部永远能看到"今天"
        if (!hasToday) pushDate(todayStr, true);
        const dates = dateKeyList ? dateKeyList.split('|') : [];
        dates.forEach(date => pushDate(date, false));

        return nodes;
    }, [dateKeyList, todayStr, hasToday, activeKey]);

    // ── 今天输入区（仅在今天还没有内容时出现）─────────────────
    // 外观刻意与 NoteBlock 完全一致：同样的日期标签、同样的分割线，
    // 让"还没写"和"已经写过"看起来是同一条时间流，而不是一张独立卡片。
    const composer = (
        <div className="mb-8 border-0 border-b-[1px] border-solid border-surface-variant pb-8">
            <div className="text-[11px] font-mono-num font-bold mb-3 text-primary">
                {todayStr}
                <span className="ml-2 text-[9px] font-semibold tracking-widest uppercase text-secondary">today</span>
            </div>
            <AutoResizeTextarea
                inputRef={composerRef}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onBlur={() => submitComposer()}
                onKeyDown={handleComposerKeyDown}
                measureTick={measureTick}
                placeholder="记下此刻…（失焦自动保存 · Ctrl / ⌘ + Enter）"
            />
        </div>
    );

    const renderBlockNode = (b) => (
        <NoteBlock
            key={b.date}
            date={b.date}
            text={b.text || ''}
            isToday={b.date === todayStr}
            onChange={handleBlockChange}
            onBlur={handleBlockBlur}
            measureTick={measureTick}
        />
    );

    const hasBlocks = sortedBlocks.length > 0;

    return (
        <div className="flex h-full" style={{ padding: '20px 0 20px 24px', marginRight: -24, boxSizing: 'border-box' }}>

            {/* 注入一个内联 style 标签专门用来隐藏 webkit 滚动条 */}
            <style>{`.hide-scroll::-webkit-scrollbar { display: none; }`}</style>

            {/* ── 左侧：倒序内容流 ────────────────────────── */}
            <div
                data-notes-scroll
                className="flex-1 pr-12 overflow-y-auto pb-32 hide-scroll"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', overflowAnchor: 'none' }}
                onScroll={handleScroll}
            >
                {/* 标题栏 */}
                <div className="flex items-baseline gap-3 mb-8">
                    <h2 className="m-0 text-lg font-bold text-on-surface">备忘录</h2>
                    <span className="text-[11px] text-outline">{blocks.length} 天记录</span>
                </div>

                {!hasBlocks ? (
                    <>
                        <div className="mb-4 text-[11px] text-outline italic">还没有记录，从今天开始 …</div>
                        {composer}
                    </>
                ) : (
                    <>
                        {/* 最近一次有内容的日期：首屏直接可见 */}
                        {renderBlockNode(sortedBlocks[0])}

                        {/* 今天还没写 → 在最新内容后面补一条「今天」的空记录；
                            当天已有内容时不再渲染独立输入框，直接编辑上面的当天块 */}
                        {!hasToday && composer}

                        {/* 更早的记录：需要时再往下滑 */}
                        {sortedBlocks.length > 1 && (
                            <>
                                <div className="text-[10px] font-bold tracking-widest text-outline-variant uppercase mb-4">
                                    更早的记录
                                </div>
                                {sortedBlocks.slice(1).map(renderBlockNode)}
                            </>
                        )}
                    </>
                )}
            </div>

            {/* ── 右侧：倒序时间轴 ────────────────────── */}
            <div className="w-16 flex-shrink-0 pl-2 border-none outline-none overflow-y-auto pb-32">
                <div className="sticky top-0 bg-background pt-5 pb-2">
                    <div className="text-[10px] font-bold text-outline tracking-widest">TIME</div>
                </div>
                {timelineNodes}
            </div>
        </div>
    );
});

export default Notes;

