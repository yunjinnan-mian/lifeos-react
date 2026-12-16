// ============================================================
// Finance Pro — DetailsStatement 对账单（真正的 <table>）
// ------------------------------------------------------------
// 和流水视图共用筛选结果，但按时间正序、每月一张表：
//   <caption> 月份 + 小计，<thead> 列头，<tbody> 按日 rowgroup，
//   <tfoot> 本月合计。这是原生表格真正该发光的地方：
//   打印、读屏、Ctrl+F、复制到 Excel 都不需要额外实现。
// 只展示、不参与累计的转账/平账会明确标出来。
// ============================================================

import { Fragment, memo, useEffect, useRef } from 'react';
import { readableTextColor } from '../utils/color';
import { fmtMoney } from '../utils/formatters';
import {
    amountText, badgesOf, fmtSigned, parseTxDate, toneOf,
} from '../utils/detailsView';

const StatementRow = memo(function StatementRow({
    row, cat, selectionMode, selected, onToggleSelect, onEdit,
}) {
    const tx = row.tx;
    const tone = toneOf(tx);
    const badges = badgesOf(tx);
    const time = parseTxDate(tx.date).time;
    const iconColor = cat?.color ? readableTextColor(cat.color, '#FFFDF6', 3) : '#7A6547';

    const runAction = () => {
        if (selectionMode) onToggleSelect(tx.id);
        else onEdit(tx);
    };

    const handleClick = (e) => {
        if (e.target.closest('input, button, a, label, select')) return;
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
        <tr
            className={`stmt-row tone-${tone}${selectionMode ? ' selecting' : ''}`}
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            title={selectionMode ? '点击选择这笔流水' : '点击编辑这笔流水'}
        >
            {selectionMode && (
                <td className="stmt-sel" data-label="选择" onClick={e => e.stopPropagation()}>
                    <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => onToggleSelect(tx.id)}
                        aria-label="选择这笔流水"
                    />
                </td>
            )}
            <td className="stmt-time" data-label="时间">{time || '—'}</td>
            <td className="stmt-desc" data-label="摘要">
                <span className="stmt-desc-text" title={tx.desc || ''}>{tx.desc || '(无说明)'}</span>
                {badges.map(b => (
                    <span key={b.label} className={`flow-badge badge-${b.tone}`}>{b.label}</span>
                ))}
            </td>
            <td className="stmt-cat" data-label="分类">
                <span className="cat-cell">
                    <span
                        className="cat-ico"
                        style={{ background: `${cat?.color || '#C4A882'}22`, color: iconColor }}
                        aria-hidden="true"
                    >
                        {cat?.icon || '•'}
                    </span>
                    <span className="stmt-cat-name">{cat?.name || tx.cat2 || '未分类'}</span>
                </span>
                {cat?.group && <span className="stmt-group">{cat.group}</span>}
            </td>
            <td className={`stmt-amt tone-${tone}`} data-label="金额">{amountText(tx)}</td>
            <td className={`stmt-cum${row.counted ? '' : ' muted'}`} data-label="累计" title={row.counted ? '' : '转账/平账不参与累计净额'}>
                {fmtSigned(row.netAfter)}
            </td>
        </tr>
    );
});

export default function DetailsStatement({
    months, catById, selectionMode, selectedIds,
    onToggleSelect, onEdit, resetKey,
}) {
    const scrollRef = useRef(null);
    const colCount = selectionMode ? 6 : 5;

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0 });
    }, [resetKey]);

    return (
        <div ref={scrollRef} className="details-scroll stmt-scroll">
            {months.map(month => (
                <section key={month.key} className="stmt-month">
                    <table className="stmt-table">
                        <caption className="stmt-caption">
                            <span className="stmt-caption-month">{month.label}</span>
                            <span className="stmt-caption-meta">
                                {month.count} 笔
                                {month.inc > 0 && ` · 收入 +¥${fmtMoney(month.inc)}`}
                                {month.exp > 0 && ` · 支出 -¥${fmtMoney(month.exp)}`}
                                {month.otherCount > 0 && ` · 其他 ${month.otherCount}（不计入累计）`}
                            </span>
                        </caption>

                        <colgroup>
                            {selectionMode && <col className="stmt-col-sel" />}
                            <col className="stmt-col-time" />
                            <col className="stmt-col-desc" />
                            <col className="stmt-col-cat" />
                            <col className="stmt-col-amt" />
                            <col className="stmt-col-cum" />
                        </colgroup>

                        <thead>
                            <tr>
                                {selectionMode && <th className="stmt-sel" scope="col"><span className="sr-only">选择</span></th>}
                                <th scope="col">时间</th>
                                <th scope="col">摘要</th>
                                <th scope="col">分类</th>
                                <th scope="col" className="stmt-amt">金额</th>
                                <th scope="col" className="stmt-cum">累计净额</th>
                            </tr>
                        </thead>

                        <tbody>
                            {month.days.map(day => (
                                <Fragment key={day.key}>
                                    <tr className="stmt-day-row">
                                        <th scope="rowgroup" colSpan={colCount}>
                                            <div className="stmt-day-inner">
                                                <span className="stmt-day-date">{day.label}</span>
                                                {day.weekday && <span className="stmt-day-week">{day.weekday}</span>}
                                                <span className="stmt-day-count">
                                                    {day.count} 笔{day.otherCount > 0 ? ` · 其他 ${day.otherCount}` : ''}
                                                </span>
                                                <span className="stmt-day-grow" />
                                                {day.inc > 0 && <span className="stmt-day-inc">+¥{fmtMoney(day.inc)}</span>}
                                                {day.exp > 0 && <span className="stmt-day-exp">-¥{fmtMoney(day.exp)}</span>}
                                                {(day.inc !== 0 || day.exp !== 0) && (
                                                    <span className={`stmt-day-net${day.inc !== 0 && day.exp !== 0 ? '' : ' solo'}${day.net < 0 ? ' negative' : ''}`}>
                                                        {fmtSigned(day.net)}
                                                    </span>
                                                )}
                                                {day.inc === 0 && day.exp === 0 && day.otherCount > 0 && (
                                                    <span className="stmt-day-net">其他 {day.otherCount} · 不计入</span>
                                                )}
                                            </div>
                                        </th>
                                    </tr>
                                    {day.rows.map(row => (
                                        <StatementRow
                                            key={row.tx.id}
                                            row={row}
                                            cat={catById?.get(row.tx.cat2)}
                                            selectionMode={selectionMode}
                                            selected={selectedIds.has(row.tx.id)}
                                            onToggleSelect={onToggleSelect}
                                            onEdit={onEdit}
                                        />
                                    ))}
                                </Fragment>
                            ))}
                        </tbody>

                        <tfoot>
                            <tr className="stmt-total">
                                {selectionMode && <td />}
                                <td colSpan={3}>
                                    本月合计
                                    {month.inc > 0 && ` · 收入 +¥${fmtMoney(month.inc)}`}
                                    {month.exp > 0 && ` · 支出 -¥${fmtMoney(month.exp)}`}
                                    {month.otherCount > 0 && ` · 其他 ${month.otherCount} 笔不计入`}
                                </td>
                                <td className={`stmt-amt${month.net < 0 ? ' negative' : ''}`} data-label="净额">{fmtSigned(month.net)}</td>
                                <td className="stmt-cum" data-label="累计">{fmtSigned(month.closing)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </section>
            ))}
        </div>
    );
}

