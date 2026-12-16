// ============================================================
// Finance Pro — 账单明细的“视图模型”（纯函数）
// ------------------------------------------------------------
// 明细页有两种呈现：按日流水的账本、可打印的对账单。
// 两者共用同一份筛选结果，但需要不同的分组与累计方式：
//   - 流水：按“月 → 日 → 笔”分组，日头展示当天收支小计；
//   - 对账单：按时间正序累计，每一笔都带“累计净额”。
// 把分组/累计放在这里，组件只负责画，不再各自算一套数字。
// ============================================================

import { isStatTx } from './stats';
import { fmtMoney } from './formatters';

const WEEKDAY_FMT = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' });

export const TYPE_LABELS = { income: '收入', expense: '支出', transfer: '转账', adjust: '平账' };
export const TYPE_TONES = { income: 'income', expense: 'expense', transfer: 'transfer', adjust: 'adjust' };
export const UNKNOWN_MONTH = 'unknown';

const pad2 = (n) => String(n).padStart(2, '0');

/** 从流水日期里取出年/月/日/时间；兼容历史遗留的未补零与带 T 格式 */
export function parseTxDate(dateStr) {
    const raw = String(dateStr || '').trim().replace(/\//g, '-').replace('T', ' ');
    const [datePart = '', ...rest] = raw.split(/\s+/);
    const [y, m, d] = datePart.split('-').map(Number);
    const valid = Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d) && m >= 1 && m <= 12 && d >= 1 && d <= 31;
    const time = (rest[0] || '').slice(0, 5);
    return {
        valid,
        y: valid ? y : 0,
        m: valid ? m : 0,
        d: valid ? d : 0,
        time,
        monthKey: valid ? `${y}-${pad2(m)}` : UNKNOWN_MONTH,
        dayKey: valid ? `${y}-${pad2(m)}-${pad2(d)}` : UNKNOWN_MONTH,
    };
}

export function monthLabelOf(monthKey) {
    if (!monthKey || monthKey === UNKNOWN_MONTH) return '未标注月份';
    const [y, m] = monthKey.split('-');
    return `${y}年${Number(m)}月`;
}

export function dayLabelOf(dayKey) {
    if (!dayKey || dayKey === UNKNOWN_MONTH) return '日期未知';
    const [, m, d] = dayKey.split('-');
    return `${Number(m)}月${Number(d)}日`;
}

export function weekdayOf(dayKey) {
    if (!dayKey || dayKey === UNKNOWN_MONTH) return '';
    const [y, m, d] = dayKey.split('-').map(Number);
    try {
        return WEEKDAY_FMT.format(new Date(y, m - 1, d));
    } catch {
        return '';
    }
}

/** 收支统计口径下这一笔对“净额”的影响（转账/平账/平账分类 = 0） */
export function netDelta(tx) {
    if (!isStatTx(tx)) return 0;
    const amount = Number(tx.amount) || 0;
    return tx.type === 'income' ? amount : -amount;
}

/** 行上展示的金额文案：收入 +，支出 -，退款反向，转账不带符号 */
export function amountText(tx) {
    const amount = Number(tx?.amount) || 0;
    const abs = fmtMoney(Math.abs(amount));
    switch (tx?.type) {
        case 'income':
            return `${amount < 0 ? '-' : '+'}¥${abs}`;
        case 'expense':
            return `${amount < 0 ? '+' : '-'}¥${abs}`;
        case 'adjust': {
            const isInc = tx.diffDir === 'inc' || tx.cat2 === '平账收入';
            return `${isInc ? '+' : '-'}¥${abs}`;
        }
        case 'transfer':
            return `¥${abs}`;
        default:
            return `¥${abs}`;
    }
}

/** 金额语气：退款单独一类，避免和普通支出同色 */
export function toneOf(tx) {
    const amount = Number(tx?.amount) || 0;
    if (tx?.type === 'expense') return amount < 0 ? 'refund' : 'expense';
    return TYPE_TONES[tx?.type] || 'muted';
}

export function typeLabelOf(tx) {
    return TYPE_LABELS[tx?.type] || tx?.type || '其他';
}

/** 行内小徽标：退款 / 转账 / 平账 / 不计入 */
export function badgesOf(tx) {
    const badges = [];
    const amount = Number(tx?.amount) || 0;
    if (tx?.type === 'expense' && amount < 0) badges.push({ label: '退款', tone: 'refund' });
    if (tx?.type === 'transfer') badges.push({ label: '转账', tone: 'transfer' });
    if (tx?.type === 'adjust') badges.push({ label: '平账', tone: 'adjust' });
    if ((tx?.type === 'income' || tx?.type === 'expense') && !isStatTx(tx)) {
        badges.push({ label: '不计入', tone: 'muted' });
    }
    return badges;
}

/** 带符号的纯数字金额（表头已写单位时使用） */
export function fmtSigned(n) {
    const v = Number(n) || 0;
    if (v === 0) return '0.00';
    return `${v > 0 ? '+' : '-'}${fmtMoney(Math.abs(v))}`;
}

/** 带货币符号的带符号金额 */
export function fmtSignedMoney(n) {
    const v = Number(n) || 0;
    if (v === 0) return '¥0.00';
    return `${v > 0 ? '+' : '-'}¥${fmtMoney(Math.abs(v))}`;
}

/** 时间正序：日期 → createdAt → id，保证累计净额稳定 */
export function compareTxAsc(a, b) {
    const at = new Date(String(a?.date || '').replace(' ', 'T')).getTime();
    const bt = new Date(String(b?.date || '').replace(' ', 'T')).getTime();
    const av = Number.isFinite(at) ? at : 0;
    const bv = Number.isFinite(bt) ? bt : 0;
    if (av !== bv) return av - bv;
    const ac = String(a?.createdAt || '');
    const bc = String(b?.createdAt || '');
    if (ac !== bc) return ac.localeCompare(bc);
    return String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
}

function emptyTotals() {
    return { inc: 0, exp: 0, net: 0, count: 0, otherCount: 0 };
}

function addToTotals(target, tx) {
    const amount = Number(tx.amount) || 0;
    target.count += 1;
    if (isStatTx(tx)) {
        if (tx.type === 'income') target.inc += amount;
        else target.exp += amount;
        target.net = target.inc - target.exp;
    } else {
        target.otherCount += 1;
    }
}

/**
 * 流水视图：按“月 → 日”分组，保持传入顺序（父层已按用户选择的排序排好）。
 * 返回的月/日都带小计，day.txs 保持原顺序。
 */
export function buildFlowMonths(txs) {
    const months = [];
    let month = null;
    let day = null;

    (txs || []).forEach(tx => {
        const p = parseTxDate(tx.date);
        if (!month || month.key !== p.monthKey) {
            month = {
                key: p.monthKey,
                label: monthLabelOf(p.monthKey),
                days: [],
                ...emptyTotals(),
            };
            months.push(month);
            day = null;
        }
        if (!day || day.key !== p.dayKey) {
            day = {
                key: p.dayKey,
                day: p.d,
                label: dayLabelOf(p.dayKey),
                weekday: weekdayOf(p.dayKey),
                txs: [],
                ...emptyTotals(),
            };
            month.days.push(day);
        }
        day.txs.push(tx);
        addToTotals(day, tx);
        addToTotals(month, tx);
    });

    return months;
}

/** 把“月/日”分组拍平成虚拟列表项：月头 + 日组 */
export function flattenFlowMonths(months) {
    const items = [];
    (months || []).forEach(month => {
        items.push({ type: 'month', key: `month:${month.key}`, month });
        month.days.forEach(day => {
            items.push({ type: 'day', key: `day:${day.key}`, day, month });
        });
    });
    return items;
}

/**
 * 对账单视图：按时间正序重新分组，并计算每一笔之后的累计净额。
 * 累计口径与总览一致：转账 / 平账 / 平账分类不参与净额。
 */
export function buildStatementMonths(txs) {
    const sorted = [...(txs || [])].sort(compareTxAsc);
    const months = [];
    const totals = emptyTotals();
    let month = null;
    let day = null;
    let cumulative = 0;
    let seq = 0;

    sorted.forEach(tx => {
        const p = parseTxDate(tx.date);
        if (!month || month.key !== p.monthKey) {
            month = {
                key: p.monthKey,
                label: monthLabelOf(p.monthKey),
                days: [],
                opening: cumulative,
                closing: cumulative,
                ...emptyTotals(),
            };
            months.push(month);
            day = null;
        }
        if (!day || day.key !== p.dayKey) {
            day = {
                key: p.dayKey,
                label: dayLabelOf(p.dayKey),
                weekday: weekdayOf(p.dayKey),
                rows: [],
                opening: cumulative,
                closing: cumulative,
                ...emptyTotals(),
            };
            month.days.push(day);
        }

        const delta = netDelta(tx);
        const counted = isStatTx(tx);
        cumulative += delta;
        seq += 1;

        day.rows.push({ tx, delta, counted, netAfter: cumulative, seq });
        day.closing = cumulative;
        addToTotals(day, tx);
        addToTotals(month, tx);
        addToTotals(totals, tx);
        month.closing = cumulative;
    });

    return { months, totals, closing: cumulative };
}

