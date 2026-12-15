// ============================================================
// Finance Pro — Dashboard 总览透视页
// ------------------------------------------------------------
// 信息层级（自上而下）：
//   1. 年度总览：年度数字（收入 / 支出 / 结余 / 储蓄率）+ 年度行迹热力图
//   2. 年度走势：12 个月支出结构 + 收入 / 结余折线（替换原"月度透视"表格）
//   3. 月度概览：选中月的 KPI HUD + 消费排行榜
// 年度与月度共用 utils/stats 的同一套口径，避免两处数字对不上。
// ============================================================

import { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { useFinance } from '../index';
import { YearPills, MonthPills } from '../components/TimePills';
import KpiHud from '../components/KpiHud';
import Heatmap from '../components/Heatmap';
import RankingList from '../components/RankingList';
import CategoryDrilldown from '../components/CategoryDrilldown';
import TrendChart from '../components/TrendChart';
import {
    normalizeDate, currentMonthKey,
    getYearStats, getMonthStats, getYearTrend,
    getMonthCategoryRanking, getMonthCategoryTxs,
} from '../utils/stats';

// 热力图图例（结构固定，放模块级避免每次渲染重建）
const HEATMAP_LEGEND = [
    { cls: 'empty',   label: '无',   bg: '#E8DFC8' },
    { cls: 'income',  label: '收入', bg: '#C6F6D5' },
    { cls: 'expense', label: '支出', bg: '#FED7D7' },
    { cls: 'mixed',   label: '混合', bg: '#FEEBC8' },
];

// 年度 KPI 只展示整数（避免出现 .56 这种小数）
const fmtInt = (n) => Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 });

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

function getYears(txs) {
    const set = new Set();
    txs.forEach(t => {
        const cd = normalizeDate(t.date);
        if (cd) set.add(cd.slice(0, 4));
    });
    // 今年永远可选：即使还没有记录，也能切到"今年"看空面板
    set.add(String(new Date().getFullYear()));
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
    const { data: rawData } = useFinance();

    // 统一日期格式：下游 Heatmap / 图表都按 YYYY-MM-DD 取值
    const data = useMemo(() => ({
        ...rawData,
        txs: rawData.txs.map(t => ({ ...t, date: normalizeDate(t.date) })),
    }), [rawData]);

    const [pickedMonth, setPickedMonth] = useState(null);
    // 排行榜里选中的分类（只在本页展开明细，不跳转）
    const [drillCat, setDrillCat] = useState(null);
    const newestMonth = useMemo(() => getNewestMonth(data.txs), [data.txs]);

    // 用户没手动选过月份时，始终跟着最新数据走（数据异步加载完成后自动落到最新月），
    // 这样不需要在 effect 里 setState 去"同步"状态。
    const activeMonth = pickedMonth || newestMonth;
    const activeYear  = activeMonth.slice(0, 4);

    const years  = useMemo(() => getYears(data.txs), [data.txs]);
    const months = useMemo(() => getMonthsOfYear(data.txs, activeYear), [data.txs, activeYear]);

    const handleSelectYear = useCallback((y) => {
        const ym = getMonthsOfYear(data.txs, y);
        // 该年没有任何记录时月份也归位到 1 月，避免月份标题停留在别的年份
        setPickedMonth(ym.length > 0 ? ym[ym.length - 1] : `${y}-01`);
    }, [data.txs]);

    const handleSelectMonth = useCallback((m) => setPickedMonth(m), []);

    // ── 统计：年度 / 月度 / 12 个月走势共用同一套口径 ──────────
    const yearStats  = useMemo(() => getYearStats(data.txs, activeYear), [data.txs, activeYear]);
    const monthStats = useMemo(() => getMonthStats(data.txs, activeMonth), [data.txs, activeMonth]);
    const trend      = useMemo(
        () => getYearTrend(data.txs, activeYear, data.cats),
        [data.txs, activeYear, data.cats]
    );

    // 当月排行榜 + 选中分类的就地明细（点击排行榜只切换选中，不跳转）
    const ranking = useMemo(
        () => getMonthCategoryRanking(data.txs, activeMonth, data.cats, 8),
        [data.txs, activeMonth, data.cats]
    );
    // 切月后原来选中的分类可能没有记录，自动回落到当月第一名
    const selectedCatId = useMemo(() => {
        if (drillCat && ranking.some(r => r.catId === drillCat)) return drillCat;
        return ranking[0]?.catId || '';
    }, [drillCat, ranking]);
    const selectedCategory = useMemo(
        () => ranking.find(r => r.catId === selectedCatId) || null,
        [ranking, selectedCatId]
    );
    const drill = useMemo(
        () => getMonthCategoryTxs(data.txs, activeMonth, selectedCatId, 100),
        [data.txs, activeMonth, selectedCatId]
    );

    // 明细面板高度对齐左侧排行榜：实测排行榜卡片高度，写成 CSS 变量
    // （直接改样式、不经过 state，避免首帧先用自适应高度再跳成固定高度）
    const monthBottomRef = useRef(null);
    const rankCardRef = useRef(null);
    useEffect(() => {
        const grid = monthBottomRef.current;
        const card = rankCardRef.current;
        if (!grid || !card) return undefined;
        const observer = new ResizeObserver(() => {
            grid.style.setProperty('--drill-h', `${card.offsetHeight}px`);
        });
        observer.observe(card);
        return () => observer.disconnect();
    }, []);

    // ── 排行榜点击：只切选中；窄屏（面板会堆到下方）时把它滚进视野 ──
    const drillRef = useRef(null);
    const handleSelectRanking = useCallback((catId) => {
        setDrillCat(catId);
        if (window.innerWidth <= 900) {
            requestAnimationFrame(() => {
                drillRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }
    }, []);

    const [y, m] = activeMonth.split('-');
    const periodLabel = `${y}年${m}月`;
    const yearRecordCount = yearStats.incCount + yearStats.expCount;
    const yearBalColor = yearStats.bal >= 0 ? '#1DD1A1' : '#FF6B6B';
    // 收入/支出都按"净额"统计（退款是负数支出），极端情况下可能出现负值，
    // 这里统一生成带符号文案，避免出现 "+-123" 这种显示。
    const yearIncText = `${yearStats.inc >= 0 ? '+' : '-'}${fmtInt(Math.abs(yearStats.inc))}`;
    const yearExpText = `${yearStats.exp >= 0 ? '-' : '+'}${fmtInt(Math.abs(yearStats.exp))}`;
    const rateText = yearStats.rate == null ? '—' : `${Math.round(yearStats.rate * 100)}%`;

    const monthBalColor  = monthStats.bal >= 0 ? '#1DD1A1' : '#FF6B6B';
    const monthBalStatus = monthStats.bal > 0  ? `✅ ${periodLabel} 盈余 · 系统健康`
                         : monthStats.bal < 0  ? `⚠️ ${periodLabel} 赤字 · 资源告急`
                         :                       `— ${periodLabel} 收支持平`;

    return (
        <div>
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

                <div className="year-kpis">
                    <div className="year-kpi">
                        <div className="year-kpi-label">总收入</div>
                        <div className="year-kpi-value" style={{ color: '#1DD1A1' }}>
                            {yearIncText}
                        </div>
                        <div className="year-kpi-meta">{yearStats.incCount} 笔入账</div>
                    </div>
                    <div className="year-kpi">
                        <div className="year-kpi-label">总支出</div>
                        <div className="year-kpi-value" style={{ color: '#FF6B6B' }}>
                            {yearExpText}
                        </div>
                        <div className="year-kpi-meta">{yearStats.expCount} 笔支出</div>
                    </div>
                    <div className="year-kpi">
                        <div className="year-kpi-label">年度结余</div>
                        <div className="year-kpi-value" style={{ color: yearBalColor }}>
                            {(yearStats.bal >= 0 ? '+' : '') + fmtInt(yearStats.bal)}
                        </div>
                        <div className="year-kpi-meta">
                            {yearStats.bal > 0 ? '盈余' : yearStats.bal < 0 ? '赤字' : '收支持平'}
                        </div>
                    </div>
                    <div className="year-kpi">
                        <div className="year-kpi-label">储蓄率</div>
                        <div className="year-kpi-value" style={{ color: '#5B9548' }}>{rateText}</div>
                        <div className="year-kpi-meta">结余 ÷ 收入</div>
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
                        <span className="period-badge year">YEAR</span>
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

            <div className="kpi-row">
                <KpiHud
                    color="#1DD1A1"
                    icon="🏆"
                    eng="INCOME · 收益"
                    title="月度入账"
                    value={monthStats.inc.toLocaleString()}
                    barPct={monthStats.total > 0 ? (monthStats.inc / monthStats.total) * 100 : 0}
                    status={monthStats.incCount > 0
                        ? `${periodLabel} · 已结算 ${monthStats.incCount} 笔任务`
                        : `${periodLabel} · 暂无收益入账`}
                />
                <KpiHud
                    color="#FF6B6B"
                    icon="🔥"
                    eng="EXPENSE · 耗损"
                    title="资源耗损"
                    value={monthStats.exp.toLocaleString()}
                    barPct={monthStats.total > 0 ? (monthStats.exp / monthStats.total) * 100 : 0}
                    status={monthStats.expCount > 0
                        ? `${periodLabel} · 消耗比 ${Math.round(monthStats.total > 0 ? (monthStats.exp / monthStats.total) * 100 : 0)}%，共 ${monthStats.expCount} 笔`
                        : `${periodLabel} · 暂无资源消耗`}
                />
                <KpiHud
                    color={monthBalColor}
                    icon="⚡"
                    eng="BALANCE · 存档"
                    title="净存档值"
                    value={(monthStats.bal >= 0 ? '+' : '') + monthStats.bal.toLocaleString()}
                    barPct={monthStats.inc > 0
                        ? (Math.abs(monthStats.bal) / monthStats.inc) * 100
                        : (monthStats.bal !== 0 ? 100 : 0)}
                    status={monthBalStatus}
                />
            </div>

            <div className="month-bottom" ref={monthBottomRef}>
                <div className="card" ref={rankCardRef}>
                    <div className="card-header">
                        <div className="title">消费排行榜 (Top)</div>
                        <span className="sub-label">{periodLabel} · 点击查看明细</span>
                    </div>
                    <RankingList
                        items={ranking}
                        totalExp={monthStats.exp}
                        activeCatId={selectedCatId}
                        onSelect={handleSelectRanking}
                    />
                </div>

                <CategoryDrilldown
                    category={selectedCategory}
                    drill={drill}
                    monthLabel={periodLabel}
                    onOpenAll={() => onJumpToCategory?.(selectedCatId, activeMonth)}
                    cardRef={drillRef}
                />
            </div>

        </div>
    );
});

export default Dashboard;
