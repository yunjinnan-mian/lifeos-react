// ============================================================
// Finance Pro — TrendChart 年度 12 个月走势
// ------------------------------------------------------------
// 方向约定：0 轴以上 = 收入 / 结余，0 轴以下 = 支出（按一级分类堆叠）。
// 这样"钱进来向上、钱出去向下"的直觉和折线图的正负完全一致，
// 不会再出现"支出画在正区、结余负值却往下"的别扭感。
// 点击任意月份把下面的月度视图切过去；复用 echarts，不新增依赖。
// ============================================================

import { useEffect, useRef, memo } from 'react';
import * as echarts from 'echarts';
import { muteColor } from '../utils/color';

// 设计系统取色：与 finance.css 的主题变量一一对应
// （收入 --c-income、支出 --c-survive、结余 --c-event、主色 --primary）
// 折线用“加深变体”（与年度数字同色），纸面底上更清楚；
// tooltip 是深底，内部文字必须提亮，不能直接复用纸面深色。
const C = {
    income: '#357C57',
    balance: '#8F6208',
    active: '#477A37',
    zero: '#C4A882',
    grid: '#E2D5BE',
    axis: '#6B5334',
    tipBg: '#2C1A0E',
    tipBorder: '#5B9548',
    tipText: '#F5D68A',
    tipIncome: '#8FD9B3',
    tipExpense: '#F0A184',
    tipBalance: '#F0C04A',
};

function fmt(n) {
    return Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

function buildOption(series, activeMonth) {
    const { months, inc, exp, bal, groups } = series;
    const labels = months.map(m => `${Number(m.slice(5, 7))}月`);
    const activeIdx = months.indexOf(activeMonth);

    // 支出：一级分类堆叠柱，取负值画在 0 轴下方（栈尾那一段做圆角收口）
    const barSeries = groups.map((g, i) => ({
        name: g.name,
        type: 'bar',
        stack: 'expense',
        barMaxWidth: 26,
        itemStyle: {
            // 分类色只降一点饱和度，保留区分度，同时和纸面色板更和
            color: muteColor(g.color),
            borderRadius: i === groups.length - 1 ? [0, 0, 3, 3] : 0,
        },
        emphasis: { focus: 'series' },
        data: g.data.map(v => -v),
    }));

    return {
        animationDuration: 260,
        grid: { left: 4, right: 8, top: 14, bottom: 0, containLabel: true },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
            backgroundColor: C.tipBg,
            borderColor: C.tipBorder,
            textStyle: { color: C.tipText, fontSize: 12 },
            formatter: (params) => {
                const idx = params?.[0]?.dataIndex ?? 0;
                const row = (label, value, color) => (
                    `<div style="display:flex;justify-content:space-between;gap:20px;">` +
                    `<span>${label}</span>` +
                    `<span style="font-family:monospace;color:${color};">${value}</span></div>`
                );
                let html = `<div style="font-weight:700;margin-bottom:4px;">${labels[idx]}</div>`;
                html += row('收入', `+${fmt(inc[idx])}`, C.tipIncome);
                html += row('支出', `-${fmt(Math.abs(exp[idx]))}`, C.tipExpense);
                html += `<div style="border-top:1px dashed rgba(255,255,255,.25);margin:4px 0;padding-top:4px;">` +
                    row('结余', `${bal[idx] >= 0 ? '+' : ''}${fmt(bal[idx])}`, bal[idx] >= 0 ? C.tipBalance : C.tipExpense) +
                    `</div>`;
                const detail = groups.filter(g => g.data[idx] > 0);
                if (detail.length > 0) {
                    html += '<div style="margin-top:4px;padding-top:4px;border-top:1px dashed rgba(255,255,255,.15);">';
                    detail.forEach(g => {
                        html += `<div style="display:flex;justify-content:space-between;gap:20px;font-size:11px;color:#C4A882;">` +
                            `<span>${g.name}</span><span style="font-family:monospace;">${fmt(g.data[idx])}</span></div>`;
                    });
                    html += '</div>';
                }
                return html;
            },
        },
        xAxis: {
            type: 'category',
            data: labels,
            axisTick: { show: false },
            // 标签固定在底部；0 轴参考线由 markLine 单独画（否则标签会被拉到
            // 0 轴上，和向下的支出柱重叠）
            axisLine: { onZero: false, lineStyle: { color: C.grid } },
            axisLabel: { color: C.axis, fontSize: 11, margin: 10 },
        },
        yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: C.grid, type: 'dashed', opacity: 0.6 } },
            axisLabel: {
                color: C.axis,
                fontSize: 11,
                formatter: (v) => (Math.abs(v) >= 10000
                    ? `${(v / 10000).toFixed(v % 10000 === 0 ? 0 : 1)}万`
                    : v),
            },
        },
        series: [
            ...barSeries,
            {
                name: '收入',
                type: 'line',
                smooth: true,
                symbol: 'circle',
                symbolSize: 5,
                z: 8,
                lineStyle: { color: C.income, width: 2 },
                itemStyle: { color: C.income },
                data: inc,
                // 两条参考线：0 轴（收支分界）+ 选中月份竖线
                markLine: {
                    silent: true,
                    symbol: 'none',
                    animation: false,
                    label: { show: false },
                    lineStyle: { color: C.zero, width: 1 },
                    data: [
                        { yAxis: 0 },
                        ...(activeIdx >= 0
                            ? [{ xAxis: activeIdx, lineStyle: { color: C.active, type: 'dashed', opacity: 0.9 } }]
                            : []),
                    ],
                },
            },
            {
                name: '结余',
                type: 'line',
                smooth: true,
                symbol: 'circle',
                symbolSize: 4,
                z: 7,
                lineStyle: { color: C.balance, width: 2 },
                itemStyle: { color: C.balance },
                data: bal,
            },
        ],
    };
}

const TrendChart = memo(function TrendChart({ series, activeMonth, onSelectMonth }) {
    const wrapRef = useRef(null);
    const chartRef = useRef(null);
    // 事件回调里要读最新的数据 / 回调，避免图表实例被重建
    const seriesRef = useRef(series);
    const clickRef = useRef(onSelectMonth);

    useEffect(() => { seriesRef.current = series; }, [series]);
    useEffect(() => { clickRef.current = onSelectMonth; }, [onSelectMonth]);

    // 初始化一次：点击、容器自适应、卸载销毁都在这里
    useEffect(() => {
        const el = wrapRef.current;
        if (!el) return undefined;

        const chart = echarts.init(el);
        chartRef.current = chart;

        chart.on('click', (params) => {
            if (params?.componentType !== 'series') return;
            const month = seriesRef.current?.months?.[params.dataIndex];
            if (month) clickRef.current?.(month);
        });

        // 侧栏折叠 / 窗口缩放都会改容器宽度，用 ResizeObserver 而不是 window.resize
        const ro = new ResizeObserver(() => chart.resize());
        ro.observe(el);

        return () => {
            ro.disconnect();
            chart.dispose();
            chartRef.current = null;
        };
    }, []);

    useEffect(() => {
        const chart = chartRef.current;
        if (!chart || !series) return;
        chart.setOption(buildOption(series, activeMonth), { notMerge: true });
    }, [series, activeMonth]);

    const months = series?.months || [];
    const groups = series?.groups || [];
    const inc = series?.inc || [];
    const exp = series?.exp || [];
    const hasData = months.length > 0 && (inc.some(v => v !== 0) || exp.some(v => v !== 0));

    return (
        <>
            <div className="trend-legend">
                {groups.map(g => (
                    <span key={g.name} className="trend-legend-item">
                        <i className="trend-legend-swatch" style={{ background: muteColor(g.color) }} />
                        {g.name}
                    </span>
                ))}
                <span className="trend-legend-item">
                    <i className="trend-legend-line" style={{ background: C.income }} />
                    收入
                </span>
                <span className="trend-legend-item">
                    <i className="trend-legend-line" style={{ background: C.balance }} />
                    结余
                </span>
            </div>

            <div className="trend-canvas-wrap">
                <div ref={wrapRef} className="trend-chart" />
                {!hasData && <div className="trend-empty">该年度暂无收支记录</div>}
            </div>
        </>
    );
});

export default TrendChart;

