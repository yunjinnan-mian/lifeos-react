// ============================================================
// Finance Pro — 统计口径（Dashboard 专用，纯函数）
// ------------------------------------------------------------
// 为什么单独抽出来：之前年度矩阵表、月度 KPI、排行榜各写一套过滤条件，
// 导致同一个页面三处数字对不上（矩阵表连 adjust / 平账 都算进支出，
// 排行榜把"平账支出"算进 Top）。这里统一成 isStatTx 一处判断，
// 上层组件只做展示，不再各自复制筛选逻辑。
// ============================================================

import { getColorMap } from './catMap';

/**
 * 参与收支统计的流水：
 * - 只认 income / expense（排除 transfer 内部转账、adjust 手工调账）
 * - 排除"平账"类伪分类（cat1 或 cat2 命中即排除）
 */
export function isStatTx(t) {
    if (!t) return false;
    if (t.type !== 'income' && t.type !== 'expense') return false;
    if (t.cat1 === '平账') return false;
    if (t.cat2 && String(t.cat2).includes('平账')) return false;
    return true;
}

/** 日期统一成 YYYY-MM-DD（下游组件按这个格式取年月日） */
export function normalizeDate(d) {
    return d ? String(d).replace(/\//g, '-').substring(0, 10) : '';
}

/** 当前月份 YYYY-MM（用本地时间，避免 UTC 偏移在月初/月末取错月） */
export function currentMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function createTotals() {
    return { inc: 0, exp: 0, bal: 0, incCount: 0, expCount: 0, total: 0, rate: null };
}

function accumulate(acc, t) {
    const amount = Number(t.amount) || 0;
    if (t.type === 'income') { acc.inc += amount; acc.incCount += 1; }
    else { acc.exp += amount; acc.expCount += 1; }
    return acc;
}

function finish(acc) {
    acc.total = acc.inc + acc.exp;
    acc.bal = acc.inc - acc.exp;
    // 储蓄率只在有收入时有意义，否则返回 null 由 UI 显示 "—"
    acc.rate = acc.inc > 0 ? acc.bal / acc.inc : null;
    return acc;
}

/** 年度汇总（跟随年份胶囊） */
export function getYearStats(txs, year) {
    const acc = createTotals();
    const prefix = String(year);
    (txs || []).forEach(t => {
        if (!isStatTx(t)) return;
        if (!normalizeDate(t.date).startsWith(prefix)) return;
        accumulate(acc, t);
    });
    return finish(acc);
}

/** 月度汇总（跟随月份胶囊） */
export function getMonthStats(txs, month) {
    const acc = createTotals();
    const prefix = String(month);
    (txs || []).forEach(t => {
        if (!isStatTx(t)) return;
        if (!normalizeDate(t.date).startsWith(prefix)) return;
        accumulate(acc, t);
    });
    return finish(acc);
}

/**
 * 当月分类排行（Top N），kind 决定统计收入还是支出。
 * 口径与 KPI 一致：排除平账 / 调账 / 转账。
 * 分类名与配色在这里一次解析好，排行榜和"就地展开"的明细面板共用。
 */
export function getMonthCategoryRanking(txs, month, cats, { kind = 'expense', limit = 8 } = {}) {
    const prefix = String(month);
    const totals = new Map();   // catId -> { amount, count }

    (txs || []).forEach(t => {
        if (!isStatTx(t) || t.type !== kind) return;
        if (!normalizeDate(t.date).startsWith(prefix)) return;
        const catId = t.cat2 || '其他';
        const item = totals.get(catId) || { amount: 0, count: 0 };
        item.amount += Number(t.amount) || 0;
        item.count += 1;
        totals.set(catId, item);
    });

    const catMap = new Map((cats || []).map(c => [c.id, c]));
    const colorMap = getColorMap(cats || []);

    return [...totals.entries()]
        .sort((a, b) => b[1].amount - a[1].amount)
        .slice(0, limit)
        .map(([catId, v]) => {
            const cat = catMap.get(catId);
            return {
                catId,
                name: cat?.name || catId,
                group: cat?.group || '其他',
                color: colorMap[cat?.group] || '#CBD5E0',
                amount: v.amount,
                count: v.count,
            };
        });
}

/** 某个分类在某月的流水（按金额递减，供 Dashboard 就地展开查看） */
export function getMonthCategoryTxs(txs, month, catId, { kind = 'expense', limit = 100 } = {}) {
    if (!catId) return { items: [], total: 0, count: 0 };

    const prefix = String(month);
    const items = [];
    let total = 0;

    (txs || []).forEach(t => {
        if (!isStatTx(t) || t.type !== kind) return;
        if ((t.cat2 || '其他') !== catId) return;
        if (!normalizeDate(t.date).startsWith(prefix)) return;
        total += Number(t.amount) || 0;
        items.push(t);
    });

    // 金额递减优先；金额相同再按日期新到旧，保证顺序稳定
    items.sort((a, b) => {
        const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (diff !== 0) return diff;
        return normalizeDate(b.date).localeCompare(normalizeDate(a.date));
    });

    return { items: items.slice(0, limit), total, count: items.length };
}

/**
 * 年度 12 个月走势：收入 / 支出 / 结余 + 支出按一级分类拆解。
 * groups 的顺序与分类配置里一级分类的先后一致（未知分组排最后），
 * 颜色取 getColorMap（该一级下第一个二级分类的颜色），与排行榜同源。
 */
export function getYearTrend(txs, year, cats) {
    const prefix = String(year);
    const months = Array.from(
        { length: 12 },
        (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`
    );
    const inc = Array(12).fill(0);
    const exp = Array(12).fill(0);
    const bal = Array(12).fill(0);
    const buckets = new Map();
    const groupOrder = [];

    (txs || []).forEach(t => {
        if (!isStatTx(t)) return;
        const date = normalizeDate(t.date);
        if (!date.startsWith(prefix)) return;
        const mi = Number(date.slice(5, 7)) - 1;
        if (!(mi >= 0 && mi < 12)) return;

        const amount = Number(t.amount) || 0;
        if (t.type === 'income') {
            inc[mi] += amount;
        } else {
            exp[mi] += amount;
            const group = t.cat1 || '其他';
            if (!buckets.has(group)) {
                buckets.set(group, Array(12).fill(0));
                groupOrder.push(group);
            }
            buckets.get(group)[mi] += amount;
        }
    });

    for (let i = 0; i < 12; i++) bal[i] = inc[i] - exp[i];

    // 一级分类的展示顺序：以分类配置的 sort 为准，配置里没有的（旧数据）排后面
    const catOrder = [];
    (cats || [])
        .filter(c => c.type === 'expense' && c.group)
        .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0))
        .forEach(c => {
            if (!catOrder.includes(c.group)) catOrder.push(c.group);
        });
    groupOrder.sort((a, b) => {
        const ia = catOrder.indexOf(a);
        const ib = catOrder.indexOf(b);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
    });

    // 记录每个一级分组下的分类类型，用于判断"纯收入分组"
    // （主动收入 / 非经常收入这类名字不应该出现在支出堆叠的图例里）。
    const groupTypes = new Map();
    (cats || []).forEach(c => {
        if (!c.group) return;
        if (!groupTypes.has(c.group)) groupTypes.set(c.group, new Set());
        groupTypes.get(c.group).add(c.type);
    });
    const isIncomeOnlyGroup = (name) => {
        const types = groupTypes.get(name);
        return Boolean(types) && types.size === 1 && types.has('income');
    };

    // 图例只列真正画进图里的分组：
    // 1) 纯收入分组（主动收入 / 非经常收入）不占支出图例；
    // 2) 全年都是 0 的分组也不占图例位置，避免"图例比图多"。
    // 支出一定归属于三个支出分组之一，不存在"未归类支出"这种兜底项。
    const shownGroups = groupOrder.filter(name => {
        if (isIncomeOnlyGroup(name)) return false;
        const data = buckets.get(name) || [];
        return data.some(v => Number(v) !== 0);
    });

    const colorMap = getColorMap(cats || []);
    return {
        months,
        inc,
        exp,
        bal,
        groups: shownGroups.map(name => ({
            name,
            color: colorMap[name] || '#CBD5E0',
            data: buckets.get(name),
        })),
    };
}
