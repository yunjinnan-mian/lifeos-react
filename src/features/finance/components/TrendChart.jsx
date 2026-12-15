// ============================================================
// Finance Pro — TrendChart 年度 12 个月走势
// ------------------------------------------------------------
// 支出按一级分类堆叠成柱（保留原"月度透视"里的结构信息），
// 收入 / 结余用折线；点击任意月份把下面的月度视图切过去。
// 复用 echarts（FIFO 页已依赖），不新增任何包。
// ============================================================

import { useEffect, useRef, memo } from 'react';
import * as echarts from 'echarts';

// 设计系统取色：与 finance.css / Tailwind 主题保持一致，集中在这里便于调整
const C = {
    income: '#1DD1A1',
    expense: '#FF6B6B',
    balance: '#D4A017',
    active: '#5B9548',
    grid: '#E2D5BE',
    axis: '#8B7355',
    tipBg: '#2C1A0E',
    tipBorder: '#5B9548',
    tipText: '#F5D68A',
};

function fmt(n) {
    return Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

function buildOption(series, activeMonth) {
    const { months, inc, exp, bal, groups } = series;
    const labels = months.map(m => `${Number(m.slice(5, 7))}月`);
    const activeIdx = months.indexOf(activeMonth);

    // 支出：一级分类堆叠柱（顶层那个系列加圆角，视觉上收口）
    const barSeries = groups.map((g, i) => ({
        name: g.name,
        type: 'bar',
        stack: 'expense',
        barMaxWidth: 26,
        itemStyle: {
            color: g.color,
            borderRadius: i === groups.length - 1 ? [3, 3, 0, 0] : 0,
        },
        emphasis: { focus: 'series' },
        data: g.data,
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
                html += row('收入', `+${fmt(inc[idx])}`, C.income);
                html += row('支出', `-${fmt(Math.abs(exp[idx]))}`, C.expense);
                html += `<div style="border-top:1px dashed rgba(255,255,255,.25);margin:4px 0;padding-top:4px;">` +
                    row('结余', `${bal[idx] >= 0 ? '+' : ''}${fmt(bal[idx])}`, bal[idx] >= 0 ? C.income : C.expense) +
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
            axisLine: { lineStyle: { color: C.grid } },
            axisLabel: { color: C.axis, fontSize: 10, margin: 10 },
        },
        yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: C.grid, type: 'dashed', opacity: 0.6 } },
            axisLabel: {
                color: C.axis,
                fontSize: 10,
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
                // 选中月份：竖虚线标出，和下面的月度 KPI 对应
                markLine: activeIdx >= 0
                    ? {
                        silent: true,
                        symbol: 'none',
                        animation: false,
                        label: { show: false },
                        lineStyle: { color: C.active, type: 'dashed', width: 1, opacity: 0.9 },
                        data: [{ xAxis: activeIdx }],
                    }
                    : { data: [] },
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

// __TC_PART3__
