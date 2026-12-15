// ============================================================
// Finance Pro — Heatmap 年度行迹热力图
// 保留原版 DOM 拼接逻辑，用 useEffect 在 ref 容器中挂载
// ============================================================

import { useRef, useEffect, useState, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';

// tooltip 定位参数：集中管理，避免 20 / 170 / 175 这类魔数散落在回调里
const TIP_GAP_X = 20;    // 相对格子的水平偏移
const TIP_GAP_Y = 10;    // 相对格子的垂直抬升
const TIP_WIDTH = 175;   // 估算宽度（含 5px 间距），超出视口右缘时向左翻转
const TIP_EDGE  = 8;     // 距离视口边缘的最小留白

// 格子尺寸自适应：优先铺满容器；宽度不够时「先收紧间隙、再缩小格子」，
// 目标是半屏窗宽也不再出现横向滚动条（手机等极窄宽度才回落到最小格子 + 滚动）。
const FIT_MIN_CELL    = 4;    // 硬下限：再小就只剩色块了；常规半屏不会走到这里
const FIT_MAX_CELL    = 24;   // 上限：避免超宽屏行迹过高
const COMFORT_CELL    = 8;    // 选间隙的目标：格子至少 8px 才接受当前间隙
const GAP_STEPS       = [3, 2, 1];
const FIT_SAFETY_PX   = 2;    // 预留 2px，防亚像素舍入把 scrollWidth 撑大
const WEEKDAY_LABEL_W = 28;   // .heatmap-weekday 宽度
const WEEKDAY_LABEL_MR = 5;   // .heatmap-weekday 右外边距

/**
 * 计算让整行刚好铺满容器的格子边长。
 * 布局关系：星期列(28 + 5) + row gap + 周数 * cell + (周数-1) * gap = 容器内容宽度
 * 取 0.1px 精度并向下取整：宁可差不到 1px 的留白，也不能因为四舍五入多出
 * 半点像素把 scrollWidth 撑大、凭空冒出横向滚动条。
 */
function fitCellSize(container, weekCount) {
    const fallbackGap = GAP_STEPS[GAP_STEPS.length - 1];
    const fallback = {
        cell: FIT_MIN_CELL,
        gap: fallbackGap,
        colWidth: FIT_MIN_CELL + fallbackGap,
        leftOffset: WEEKDAY_LABEL_W + WEEKDAY_LABEL_MR + fallbackGap,
    };
    if (!container || weekCount <= 0) return fallback;

    const cs = getComputedStyle(container);
    const innerWidth = container.clientWidth
        - (parseFloat(cs.paddingLeft) || 0)
        - (parseFloat(cs.paddingRight) || 0)
        - FIT_SAFETY_PX;

    let chosen = { gap: fallbackGap, leftOffset: fallback.leftOffset, raw: 0 };
    for (const gap of GAP_STEPS) {
        const leftOffset = WEEKDAY_LABEL_W + WEEKDAY_LABEL_MR + gap;
        const available = innerWidth - leftOffset - (weekCount - 1) * gap;
        chosen = { gap, leftOffset, raw: available / weekCount };
        if (chosen.raw >= COMFORT_CELL) break;
    }

    const clamped = Math.max(FIT_MIN_CELL, Math.min(FIT_MAX_CELL, chosen.raw));
    const cell = Math.floor(clamped * 10) / 10;
    return {
        cell,
        gap: chosen.gap,
        colWidth: cell + chosen.gap,
        leftOffset: chosen.leftOffset,
    };
}

function Heatmap({ data, activeYear }) {
    const containerRef = useRef(null);
    const [tooltip, setTooltip] = useState({ visible: false, html: '', x: 0, y: 0 });

    const buildHeatmap = useCallback(() => {
        const container = containerRef.current;
        if (!container) return;

        const year = parseInt(activeYear) || new Date().getFullYear();
        const startDate = new Date(year, 0, 1);
        const endDate   = new Date(year, 11, 31);

        // ── 汇总每日数据 ──────────────────────────────────
        const dailyData = {};
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
            dailyData[key] = { income:0, expense:0, count:0, txs:[] };
        }
        data.txs.forEach(t => {
            let stdDate = String(t.date).trim().replace(/\//g, '-');
            const parts = stdDate.split('-');
            if (parts.length === 3) stdDate = `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}`;
            if (!stdDate.startsWith(year.toString()) || !dailyData[stdDate]) return;
            let effectiveType = t.type;
            if (effectiveType === 'merged') effectiveType = t.amount >= 0 ? 'income' : 'expense';
            if (t.cat2 && t.cat2.includes('平账')) return;
            if (effectiveType === 'income')  dailyData[stdDate].income  += Math.abs(t.amount);
            else if (effectiveType === 'expense') dailyData[stdDate].expense += Math.abs(t.amount);
            dailyData[stdDate].count++;
            dailyData[stdDate].txs.push({ desc: t.desc, amount: t.amount, type: effectiveType });
        });

        let maxIncome = 1, maxExpense = 1;
        Object.values(dailyData).forEach(d => {
            if (d.income  > maxIncome)  maxIncome  = d.income;
            if (d.expense > maxExpense) maxExpense = d.expense;
        });

        // ── 按周分组 ──────────────────────────────────────
        const weeks = []; let currentWeek = [];
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
            const dayData = dailyData[key];
            const rawDay  = d.getDay();
            const weekday = rawDay === 0 ? 6 : rawDay - 1; // 周一=0，周日=6
            const inc = dayData.income, exp = dayData.expense;
            let cls = 'heatmap-cell ';
            if (inc === 0 && exp === 0) cls += 'empty';
            else if (inc > 0 && exp > 0) cls += 'mixed';
            else if (inc > 0) cls += inc > maxIncome * 0.5 ? 'income-high' : 'income';
            else cls += exp > maxExpense * 0.5 ? 'expense-high' : 'expense';
            currentWeek.push({ date: key, weekday, cls, data: dayData });
            if (weekday === 6 || (d.getMonth() === 11 && d.getDate() === 31)) {
                while (currentWeek.length < 7) currentWeek.push(null);
                weeks.push(currentWeek);
                currentWeek = [];
            }
        }

        // ── 格子尺寸 + 月份标签定位 ─────────────────────────
        // 先量容器宽度再算格子边长：优先铺满，宽度不够时先缩间隙再缩格子，
        // 保证半屏也不出现横向滚动条；只有极窄宽度才回落并允许滚动。
        const { cell, gap, colWidth, leftOffset } = fitCellSize(container, weeks.length);
        container.style.setProperty('--hm-cell', `${cell}px`);
        container.style.setProperty('--hm-gap', `${gap}px`);

        const monthRanges = {};
        weeks.forEach((week, index) => {
            const validDay = week.find(d => d?.date);
            if (validDay) {
                const mIndex = parseInt(validDay.date.split('-')[1]) - 1;
                if (!monthRanges[mIndex]) monthRanges[mIndex] = { start: index, end: index };
                else monthRanges[mIndex].end = index;
            }
        });

        // ── 构建 DOM ──────────────────────────────────────
        // 格子被压小时，月份标签会互相重叠：月宽不足 30px 时改为只标 1/4/7/10 月，
        // 分隔线仍然每月都画，月份节奏不会丢。
        const showAllMonths = colWidth * 4.35 >= 30;

        let html = '<div class="heatmap-months">';
        const monthNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
        Object.keys(monthRanges).forEach(key => {
            const m = parseInt(key), range = monthRanges[m];
            const centerPos = ((range.start + range.end) / 2 * colWidth) + leftOffset;
            if (showAllMonths || m % 3 === 0) {
                html += `<div class="heatmap-month" style="left:${centerPos}px">${monthNames[m]}</div>`;
            }
            if (m > 0) {
                const linePos = (range.start * colWidth) + leftOffset - (colWidth / 2);
                html += `<div class="heatmap-divider" style="left:${linePos}px"></div>`;
            }
        });
        html += '</div>';

        const weekdayLabels = ['一','二','三','四','五','六','日'];
        for (let w = 0; w < 7; w++) {
            html += `<div class="heatmap-row"><div class="heatmap-weekday">${weekdayLabels[w]}</div><div class="heatmap-days">`;
            weeks.forEach(week => {
                const day = week.find(d => d?.weekday === w);
                if (day) {
                    const top3 = (day.data.txs || []).sort((a, b) => b.amount - a.amount).slice(0, 3);
                    html += `<div class="${day.cls}"
                        data-date="${day.date}"
                        data-income="${day.data.income.toFixed(2)}"
                        data-expense="${day.data.expense.toFixed(2)}"
                        data-count="${day.data.count}"
                        data-details="${encodeURIComponent(JSON.stringify(top3))}"
                    ></div>`;
                } else {
                    html += `<div class="heatmap-cell empty" style="visibility:hidden"></div>`;
                }
            });
            html += '</div></div>';
        }
        // DOM 即将整体替换，旧格子的 mouseleave 不会再触发 → 主动收起 tooltip
        setTooltip(prev => (prev.visible ? { ...prev, visible: false } : prev));
        container.innerHTML = html;

        // ── 绑定 tooltip 事件 ─────────────────────────────
        container.querySelectorAll('.heatmap-cell[data-date]').forEach(cell => {
            cell.addEventListener('mouseenter', () => {
                const date    = cell.dataset.date;
                const income  = parseFloat(cell.dataset.income);
                const expense = parseFloat(cell.dataset.expense);
                const count   = parseInt(cell.dataset.count);
                let details   = [];
                // 详情串由本组件自己序列化，理论上不会坏；坏掉时只丢失明细，
                // 金额汇总仍然展示，不要让 tooltip 整个抛错消失。
                try { if (cell.dataset.details) details = JSON.parse(decodeURIComponent(cell.dataset.details)); } catch { /* 忽略损坏的明细 */ }

                let content = `<div style="font-weight:800;margin-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.2);padding-bottom:4px;">${date}</div>`;
                if (count === 0) {
                    content += '<div style="color:#A0AEC0;font-size:11px;">无交易记录</div>';
                } else {
                    if (income  > 0) content += `<div style="color:#68D391;font-weight:600;font-size:12px;margin-bottom:2px;">收入: +¥${income.toLocaleString()}</div>`;
                    if (expense > 0) content += `<div style="color:#F56565;font-weight:600;font-size:12px;margin-bottom:2px;">支出: -¥${expense.toLocaleString()}</div>`;
                    content += '<div style="height:1px;background:rgba(255,255,255,0.1);margin:6px 0;"></div><div style="display:flex;flex-direction:column;gap:4px;">';
                    details.forEach(t => {
                        const color = t.type === 'income' ? '#68D391' : '#F56565';
                        const sign  = t.type === 'income' ? '+' : '-';
                        const desc  = (t.desc || '').length > 5 ? (t.desc || '').substring(0,5)+'..' : (t.desc || '');
                        content += `<div style="display:flex;justify-content:space-between;font-size:11px;align-items:center;"><span style="color:#E2E8F0;margin-right:10px;">${desc}</span><span style="color:${color};font-family:monospace;">${sign}${t.amount.toLocaleString()}</span></div>`;
                    });
                    content += '</div>';
                    if (count > 3) content += `<div style="text-align:center;color:#718096;font-size:10px;margin-top:6px;border-top:1px dashed rgba(255,255,255,0.1);padding-top:2px;">... 还有 ${count-3} 笔 ...</div>`;
                }

                // tooltip 用 position: fixed 渲染，坐标必须是视口坐标：
                // 叠加 window.scrollX / scrollY 会在文档滚动后整体偏移。
                const rect = cell.getBoundingClientRect();
                let left = rect.left + TIP_GAP_X;
                let top  = rect.top  - TIP_GAP_Y;
                if (left + TIP_WIDTH > window.innerWidth) left = rect.left - TIP_WIDTH;
                if (left < TIP_EDGE) left = TIP_EDGE;
                if (top < TIP_EDGE)  top  = TIP_EDGE;

                setTooltip({ visible: true, html: content, x: left, y: top });
            });
            cell.addEventListener('mouseleave', () => setTooltip(t => ({ ...t, visible: false })));
        });
    }, [data, activeYear]);

    useEffect(() => { buildHeatmap(); }, [buildHeatmap]);

    // 容器宽度变化（侧栏折叠 / 窗口缩放 / 布局切换）时重算格子尺寸。
    // 防抖 150ms：侧栏折叠有 0.25s 过渡动画，逐帧重建 innerHTML 会白白抖动。
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return undefined;

        let timer = 0;
        let lastWidth = el.clientWidth;

        const observer = new ResizeObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const width = el.clientWidth;
                if (Math.abs(width - lastWidth) < 2) return;  // 只关心宽度变化
                lastWidth = width;
                buildHeatmap();
            }, 150);
        });
        observer.observe(el);

        return () => {
            observer.disconnect();
            clearTimeout(timer);
        };
    }, [buildHeatmap]);

    return (
        <>
            <div ref={containerRef} className="heatmap-container" />
            {tooltip.visible && createPortal(
                // 只 portal tooltip 本身，绝不能再套 .finance-root 容器：
                // 那个容器带 height:100vh、display:flex 且处于文档流中，挂到 body 后
                // 直接把页面撑高 → 右侧凭空出现窗口滚动条；hover 时随 tooltip 反复
                // 挂载/卸载 → 滚动条闪现 → 布局抖动 → 鼠标不断进出格子 → 整页闪烁。
                <div
                    className="heatmap-tooltip ht-portal"
                    style={{ left: tooltip.x, top: tooltip.y }}
                    dangerouslySetInnerHTML={{ __html: tooltip.html }}
                />,
                document.body
            )}
        </>
    );
}

export default memo(Heatmap);
