// ============================================================
// Finance Pro — Dashboard 总览透视页
// ------------------------------------------------------------
// 信息层级（自上而下）：
//   1. 年度总览：年度数字（收入 / 支出 / 结余 / 储蓄率）+ 年度行迹热力图
//   2. 年度走势：12 个月支出结构 + 收入 / 结余折线（替换原"月度透视"表格）
//   3. 月度概览：选中月的统计条 + 消费 / 收入排行榜
// 年度与月度共用 utils/stats 的同一套口径，避免两处数字对不上。
// ============================================================

import { useState, useCallback, useMemo, memo } from 'react';
import { useFinance } from '../index';
import { YearPills, MonthPills } from '../components/TimePills';
import Heatmap from '../components/Heatmap';
import CategoryBoard from '../components/CategoryBoard';
import TrendChart from '../components/TrendChart';
import {
    normalizeDate, currentMonthKey,
    getYearStats, getMonthStats, getYearTrend,
} from '../utils/stats';
import { isFinanceArchive } from '../archive/archiveMode';

// 热力图图例（颜色直接引用 CSS 变量，和 heatmap-cell 的样式同源）
const HEATMAP_LEGEND = [
    { cls: 'empty',   label: '无',   bg: 'var(--heat-empty)' },
    { cls: 'income',  label: '收入', bg: 'var(--heat-income)' },
    { cls: 'expense', label: '支出', bg: 'var(--heat-expense)' },
    { cls: 'mixed',   label: '混合', bg: 'var(--heat-mixed)' },
];

// 年度 KPI 只展示整数（避免出现 .56 这种小数）
const fmtInt = (n) => Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 });

// 带符号金额：0 不显示正负号，避免出现 “-0 / +0”
const signedInt = (n, pos = '+', neg = '-') => {
    const v = Number(n) || 0;
    if (v === 0) return '0';
    return `${v > 0 ? pos : neg}${fmtInt(Math.abs(v))}`;
};

// ── 时间派生工具 ─────────────────────────────────────────

/** 从 txs 中找最新一条交易的月份 */
function getNewestMonth(txs) {
    if (!txs.length) return currentMonthKey();
    const newest = txs.reduce((max, t) => {
        const cd = normalizeDate(t.date);
        return cd > max ? cd : max;
    }, '');
    return newest ? newest.slice(0, 7) : currentMonthKey();
}

function getYears(txs, includeCurrent = true) {
    const set = new Set();
    txs.forEach(t => {
        const cd = normalizeDate(t.date);
        if (cd) set.add(cd.slice(0, 4));
    });
    // 今年永远可选：即使还没有记录，也能切到"今年"看空面板
    // 封存副本例外：只展示归档年份，避免出现一个永远空的 2027 胶囊
    if (includeCurrent) set.add(String(new Date().getFullYear()));
    return [...set].sort();
}

function getMonthsOfYear(txs, year) {
    const set = new Set();
    txs.forEach(t => {
        const cd = normalizeDate(t.date);
        if (cd.startsWith(year)) set.add(cd.slice(0, 7));
    });
    return [...set].sort();
}

// ════════════════════════════════════════════════════════════

const Dashboard = memo(function Dashboard({ onJumpToCategory }) {
    const { data: rawData, availableYears, loadYear } = useFinance();

    // 统一日期格式：下游 Heatmap / 图表都按 YYYY-MM-DD 取值
    const data = useMemo(() => ({
        ...rawData,
        txs: rawData.txs.map(t => ({ ...t, date: normalizeDate(t.date) })),
    }), [rawData]);

    const [pickedMonth, setPickedMonth] = useState(null);
    const newestMonth = useMemo(() => getNewestMonth(data.txs), [data.txs]);

    // 用户没手动选过月份时，始终跟着最新数据走（数据异步加载完成后自动落到最新月），
    // 这样不需要在 effect 里 setState 去"同步"状态。
    const activeMonth = pickedMonth || newestMonth;
    const activeYear  = activeMonth.slice(0, 4);

    const archiveMode = isFinanceArchive();
    const years = useMemo(() => {
        const set = new Set((availableYears || []).map(String));
        // 线上永远给“今年”留一个入口：即使还没有第一笔记录，也能切过去开始记。
        if (!archiveMode) set.add(String(new Date().getFullYear()));
        if (set.size === 0) return getYears(data.txs, false);
        return [...set].sort();
    }, [availableYears, archiveMode, data.txs]);
    const months = useMemo(() => getMonthsOfYear(data.txs, activeYear), [data.txs, activeYear]);

    const handleSelectYear = useCallback(async (y) => {
        // 年份没加载过时，先按年拉取；加载完成后再定位到该年最新月份。
        const merged = await loadYear?.(y);
        const list = merged || data.txs;
        const ym = getMonthsOfYear(list, y);
        setPickedMonth(ym.length > 0 ? ym[ym.length - 1] : `${y}-01`);
    }, [loadYear, data.txs]);

    const handleSelectMonth = useCallback((m) => setPickedMonth(m), []);

    // ── 统计：年度 / 月度 / 12 个月走势共用同一套口径 ──────────
    const yearStats  = useMemo(() => getYearStats(data.txs, activeYear), [data.txs, activeYear]);
    const monthStats = useMemo(() => getMonthStats(data.txs, activeMonth), [data.txs, activeMonth]);
    const trend      = useMemo(
        () => getYearTrend(data.txs, activeYear, data.cats),
        [data.txs, activeYear, data.cats]
    );

    // 两块面板的「查看全部」：跳到明细页并带上 { 分类, 月份, 收支类型 } 筛选
    const openExpenseAll = useCallback(
        (catId) => onJumpToCategory?.(catId, activeMonth, 'expense'),
        [onJumpToCategory, activeMonth]
    );
    const openIncomeAll = useCallback(
        (catId) => onJumpToCategory?.(catId, activeMonth, 'income'),
        [onJumpToCategory, activeMonth]
    );

    const [y, m] = activeMonth.split('-');
    const periodLabel = `${y}年${m}月`;
    const yearRecordCount = yearStats.incCount + yearStats.expCount;
    // 收入/支出都按"净额"统计（退款是负数支出），极端情况下可能出现负值，
    // 这里统一生成带符号文案，避免出现 "+-123" 这种显示。
    const yearIncText = signedInt(yearStats.inc);
    const yearExpText = signedInt(-yearStats.exp);
    const rateText = yearStats.rate == null ? '—' : `${Math.round(yearStats.rate * 100)}%`;

    // 月度统计条：数字 + 占比条 + 一行状态（和年度条共用 .stat-* 样式）
    const monthIncText = signedInt(monthStats.inc);
    const monthExpText = signedInt(-monthStats.exp);
    const monthBalText = signedInt(monthStats.bal);
    const monthTotal = monthStats.total || 0;
    const flowPct = (v) => (monthTotal > 0
        ? Math.max(0, Math.min(100, Math.round((v / monthTotal) * 100)))
        : 0);
    const incPct = flowPct(monthStats.inc);
    const expPct = flowPct(monthStats.exp);
    const balPct = monthStats.inc > 0
        ? Math.min(100, Math.round((Math.abs(monthStats.bal) / monthStats.inc) * 100))
        : (monthStats.bal !== 0 ? 100 : 0);
    const monthBalStatus = monthStats.bal > 0 ? `盈余 · 结余率 ${balPct}%`
                         : monthStats.bal < 0 ? `赤字 · 结余率 ${balPct}%`
                         :                       '收支持平';

    return (
        <div className="dashboard-page">
            {/* 年份是全局上下文，放页面顶部；月份条已挪到月度区块上方 */}
            <YearPills
                years={years}
                activeYear={activeYear}
                onSelectYear={handleSelectYear}
            />

            {/* ══ 年度总览：数字 + 行迹 ═══════════════════════ */}
            <div className="card year-card">
                <div className="card-header">
                    <div className="title">
                        <i className="ri-calendar-line" /> {activeYear} 年度
                        <span className="period-badge year">YEAR</span>
                    </div>
                    <span className="sub-label">{yearRecordCount} 笔收支记录</span>
                </div>

                <div className="stat-strip stat-strip--year">
                    <div className="stat-tile stat-tile--income">
                        <div className="stat-label">总收入</div>
                        <div className="stat-value">{yearIncText}</div>
                        <div className="stat-meta">{yearStats.incCount} 笔入账</div>
                    </div>
                    <div className="stat-tile stat-tile--expense">
                        <div className="stat-label">总支出</div>
                        <div className="stat-value">{yearExpText}</div>
                        <div className="stat-meta">{yearStats.expCount} 笔支出</div>
                    </div>
                    <div className={`stat-tile stat-tile--balance${yearStats.bal < 0 ? ' negative' : ''}`}>
                        <div className="stat-label">年度结余</div>
                        <div className="stat-value">{signedInt(yearStats.bal)}</div>
                        <div className="stat-meta">
                            {yearStats.bal > 0 ? '盈余' : yearStats.bal < 0 ? '赤字' : '收支持平'}
                        </div>
                    </div>
                    <div className="stat-tile stat-tile--rate">
                        <div className="stat-label">储蓄率</div>
                        <div className="stat-value">{rateText}</div>
                        <div className="stat-meta">结余 ÷ 收入</div>
                    </div>
                </div>

                <div className="year-block">
                    <div className="year-block-head">
                        年度行迹<span>每天的收入 / 支出分布</span>
                    </div>
                    <Heatmap data={data} activeYear={activeYear} />
                    <div className="heatmap-legend">
                        <span style={{ fontWeight: 600 }}>图例：</span>
                        {HEATMAP_LEGEND.map(item => (
                            <div key={item.cls} className="heatmap-legend-item">
                                <div className="heatmap-legend-box" style={{ background: item.bg, borderColor: item.bg }} />
                                {item.label}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ══ 年度走势：12 个月（替换原月度透视表格）═══════ */}
            <div className="card trend-card">
                <div className="card-header">
                    <div className="title">
                        <i className="ri-line-chart-line" /> 年度走势
                    </div>
                    <span className="sub-label">按月 · 支出向下堆叠 + 收入 / 结余 · 点击月份切换</span>
                </div>
                <TrendChart series={trend} activeMonth={activeMonth} onSelectMonth={handleSelectMonth} />
            </div>

            {/* ══ 月度概览：月份切换 + KPI + 排行榜 ═══════════ */}
            <div className="month-head">
                <div className="month-title">
                    <i className="ri-calendar-check-line" /> {periodLabel} · 月度概览
                </div>
                <span className="period-badge month">MONTH</span>
            </div>

            {/* 月份条放在月度内容上方，跟年份条分层 */}
            <MonthPills
                months={months}
                activeMonth={activeMonth}
                onSelectMonth={handleSelectMonth}
            />

            <div className="stat-strip stat-strip--month">
                <div className="stat-tile stat-tile--income">
                    <div className="stat-label">本月收入</div>
                    <div className="stat-value">{monthIncText}</div>
                    <div className="stat-meta">
                        {monthStats.incCount > 0 ? `${monthStats.incCount} 笔入账` : '暂无收益入账'}
                    </div>
                    <div className="stat-track">
                        <div className="stat-fill" style={{ width: `${incPct}%` }} />
                    </div>
                </div>
                <div className="stat-tile stat-tile--expense">
                    <div className="stat-label">本月支出</div>
                    <div className="stat-value">{monthExpText}</div>
                    <div className="stat-meta">
                        {monthStats.expCount > 0
                            ? `${monthStats.expCount} 笔支出 · 消耗比 ${expPct}%`
                            : '暂无资源消耗'}
                    </div>
                    <div className="stat-track">
                        <div className="stat-fill" style={{ width: `${expPct}%` }} />
                    </div>
                </div>
                <div className={`stat-tile stat-tile--balance${monthStats.bal < 0 ? ' negative' : ''}`}>
                    <div className="stat-label">本月结余</div>
                    <div className="stat-value">{monthBalText}</div>
                    <div className="stat-meta">{monthBalStatus}</div>
                    <div className="stat-track">
                        <div className="stat-fill" style={{ width: `${balPct}%` }} />
                    </div>
                </div>
            </div>

            {/* 消费：排行 + 就地明细 */}
            <CategoryBoard
                kind="expense"
                title="消费排行榜 (Top)"
                emptyText="本月暂无消费数据"
                monthLabel={periodLabel}
                month={activeMonth}
                txs={data.txs}
                cats={data.cats}
                total={monthStats.exp}
                onOpenAll={openExpenseAll}
            />

            {/* 收入：结构完全对称的一块 */}
            <CategoryBoard
                kind="income"
                title="收入排行 (Top)"
                emptyText="本月暂无收入数据"
                monthLabel={periodLabel}
                month={activeMonth}
                txs={data.txs}
                cats={data.cats}
                total={monthStats.inc}
                onOpenAll={openIncomeAll}
            />

        </div>
    );
});

export default Dashboard;
