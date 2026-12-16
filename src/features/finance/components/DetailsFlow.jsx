// ============================================================
// Finance Pro — DetailsFlow 流水时间线（账本形态）
// ------------------------------------------------------------
// 数据结构：月 → 日 → 笔。每个“日”是原生 <details>：
//   summary 展示当天小计，展开后是当天的流水行。
// 虚拟化按“日组”而不是单行：一天通常只有几笔到几十笔，
// 一天一个虚拟项既能让行高随折叠变化，也不会把 DOM 拆得太碎。
// 这里不画列头，因为账簿的“列”由摘要行和金额对齐提供，
// 不再用 8 列固定网格把说明挤到最窄。
// ============================================================

import { memo, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { readableTextColor } from '../utils/color';
import { fmtMoney } from '../utils/formatters';
import {
    amountText, badgesOf, fmtSignedMoney, parseTxDate, toneOf,
} from '../utils/detailsView';

const ROW_HEIGHT = 46;
const DAY_HEAD = 56;
const MONTH_HEAD = 48;

const FlowRow = memo(function FlowRow({
    tx, cat, dayMax, selectionMode, selected,
    onToggleSelect, onEdit,
}) {
    const tone = toneOf(tx);
    const badges = badgesOf(tx);
    const time = parseTxDate(tx.date).time;
    const pct = dayMax > 0 ? Math.min(100, (Math.abs(Number(tx.amount) || 0) / dayMax) * 100) : 0;
    const iconColor = cat?.color ? readableTextColor(cat.color, '#FFFDF6', 3) : '#7A6547';

    const runAction = () => {
        if (selectionMode) onToggleSelect(tx.id);
        else onEdit(tx);
    };

    const handleClick = (e) => {
        if (e.target.closest('input, button, a, label, select')) return;
        // 用户正在选文字时不弹编辑框，避免“复制一段说明”变成打开弹窗
        const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
        if (selection && String(selection).trim()) return;
        runAction();
    };

    const handleKeyDown = (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            runAction();
        }
    };

    return (
        <li
            className={`flow-row tone-${tone}${selectionMode ? ' selecting' : ''}`}
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            title={selectionMode ? '点击选择这笔流水' : '点击编辑这笔流水'}
        >
            {selectionMode && (
                <span className="flow-sel" onClick={e => e.stopPropagation()}>
                    <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => onToggleSelect(tx.id)}
                        aria-label="选择这笔流水"
                    />
                </span>
            )}
            <span
                className="flow-ico"
                style={{ background: `${cat?.color || '#C4A882'}22`, color: iconColor }}
                aria-hidden="true"
            >
                {cat?.icon || '•'}
            </span>
            <span className="flow-main">
                <span className="flow-desc" title={tx.desc || ''}>{tx.desc || '(无说明)'}</span>
                <span className="flow-sub">
                    <span className="flow-cat">{cat?.name || tx.cat2 || '未分类'}</span>
                    {cat?.group && <span className="flow-group">{cat.group}</span>}
                    {badges.map(b => (
                        <span key={b.label} className={`flow-badge badge-${b.tone}`}>{b.label}</span>
                    ))}
                </span>
            </span>
            <span className="flow-time">{time || '—'}</span>
            <span className="flow-amt">
                <span className={`flow-amt-val tone-${tone}`}>{amountText(tx)}</span>
                <span className="flow-strength" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                </span>
            </span>
        </li>
    );
});


const FlowDay = memo(function FlowDay({
    day, catById, open, selectionMode, selectedIds, onToggleDay,
    onToggleSelect, onEdit,
}) {
    const dayMax = day.txs.reduce((m, t) => Math.max(m, Math.abs(Number(t.amount) || 0)), 0);
    const hasIncome = day.inc > 0;
    const hasExpense = day.exp > 0;

    return (
        <details
            className="flow-day"
            open={open}
            onToggle={e => onToggleDay(day.key, e.currentTarget.open)}
        >
            <summary className="flow-day-summary">
                <span className="flow-day-date">{day.label}</span>
                {day.weekday && <span className="flow-day-week">{day.weekday}</span>}
                <span className="flow-day-count">
                    {day.count} 笔{day.otherCount > 0 ? ` · 其他 ${day.otherCount}` : ''}
                </span>
                <span className="flow-day-grow" />
                {hasIncome && <span className="flow-day-inc">+¥{fmtMoney(day.inc)}</span>}
                {hasExpense && <span className="flow-day-exp">-¥{fmtMoney(day.exp)}</span>}
                {/* 桌面：只有收入或只有支出时不再重复净额；手机：显示统一净额 */}
                {(hasIncome || hasExpense) && (
                    <span className={`flow-day-net${hasIncome && hasExpense ? '' : ' solo'}${day.net < 0 ? ' negative' : ''}`}>
                        {fmtSignedMoney(day.net)}
                    </span>
                )}
                <i className="ri-arrow-down-s-line flow-day-chev" aria-hidden="true" />
            </summary>

            <ul className="flow-list">
                {day.txs.map(tx => (
                    <FlowRow
                        key={tx.id}
                        tx={tx}
                        cat={catById?.get(tx.cat2)}
                        dayMax={dayMax}
                        selectionMode={selectionMode}
                        selected={selectedIds.has(tx.id)}
                        onToggleSelect={onToggleSelect}
                        onEdit={onEdit}
                    />
                ))}
            </ul>
        </details>
    );
});

const FlowMonth = memo(function FlowMonth({ month }) {
    return (
        <div className="flow-month-row">
            <span className="flow-month-name">{month.label}</span>
            <span className="flow-month-meta">
                {month.count} 笔
                {month.inc > 0 && ` · 收入 +¥${fmtMoney(month.inc)}`}
                {month.exp > 0 && ` · 支出 -¥${fmtMoney(month.exp)}`}
                {month.otherCount > 0 && ` · 其他 ${month.otherCount}`}
            </span>
        </div>
    );
});

const FlowFlat = memo(function FlowFlat({
    item, catById, selectionMode, selectedIds, onToggleSelect, onEdit,
}) {
    return (
        <div className="flow-flat">
            <div className="flow-month-row">
                <span className="flow-month-name">按金额排序</span>
                <span className="flow-month-meta">
                    {item.txs.length} 笔 · 单笔最大 ¥{fmtMoney(item.dayMax)}
                </span>
            </div>
            <ul className="flow-list">
                {item.txs.map(tx => (
                    <FlowRow
                        key={tx.id}
                        tx={tx}
                        cat={catById?.get(tx.cat2)}
                        dayMax={item.dayMax}
                        selectionMode={selectionMode}
                        selected={selectedIds.has(tx.id)}
                        onToggleSelect={onToggleSelect}
                        onEdit={onEdit}
                    />
                ))}
            </ul>
        </div>
    );
});

export default function DetailsFlow({
    items, catById, collapsedDays, onToggleDay,
    selectionMode, selectedIds, onToggleSelect, onEdit, resetKey,
}) {
    const scrollRef = useRef(null);
    const virtualizer = useVirtualizer({
        count: items.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: (index) => {
            const item = items[index];
            if (!item) return ROW_HEIGHT;
            if (item.type === 'month') return MONTH_HEAD;
            if (item.type === 'flat') return DAY_HEAD + item.txs.length * ROW_HEIGHT;
            return collapsedDays.has(item.day.key) ? DAY_HEAD : DAY_HEAD + item.day.txs.length * ROW_HEIGHT;
        },
        getItemKey: (index) => items[index]?.key ?? index,
        overscan: 5,
    });

    // 折叠/展开/选择模式变化后，日组实际高度变了：让虚拟器重新量一遍
    useEffect(() => {
        virtualizer.measure();
    }, [collapsedDays, selectionMode, items, virtualizer]);

    // 换筛选时回到顶部；折叠单日不应打断当前滚动位置
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0 });
    }, [resetKey]);

    return (
        <div ref={scrollRef} className="details-scroll flow-scroll">
            <div className="flow-space" style={{ height: `${virtualizer.getTotalSize()}px` }}>
                {virtualizer.getVirtualItems().map(virtualItem => {
                    const item = items[virtualItem.index];
                    if (!item) return null;
                    return (
                        <div
                            key={virtualItem.key}
                            data-index={virtualItem.index}
                            ref={virtualizer.measureElement}
                            className="flow-vitem"
                            style={{ transform: `translateY(${virtualItem.start}px)` }}
                        >
                            {item.type === 'flat' ? (
                                <FlowFlat
                                    item={item}
                                    catById={catById}
                                    selectionMode={selectionMode}
                                    selectedIds={selectedIds}
                                    onToggleSelect={onToggleSelect}
                                    onEdit={onEdit}
                                />
                            ) : item.type === 'month' ? (
                                <FlowMonth month={item.month} />
                            ) : (
                                <FlowDay
                                    day={item.day}
                                    catById={catById}
                                    open={!collapsedDays.has(item.day.key)}
                                    selectionMode={selectionMode}
                                    selectedIds={selectedIds}
                                    onToggleDay={onToggleDay}
                                    onToggleSelect={onToggleSelect}
                                    onEdit={onEdit}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

