// ============================================================
// Finance Pro — TimePills 时间胶囊导航条
// ------------------------------------------------------------
// 年份和月份拆成两个独立组件：
//   YearPills  —— 全局上下文，放在页面顶部；
//   MonthPills —— 只作用于月度区块，放在月度内容上方。
// 原来两条控制条挤在一起，年份/月份层级分不清，也不利于年度/月度分区。
// ============================================================

import { memo } from 'react';

function PillsBar({ label, children }) {
    return (
        <div className="time-pill-bar">
            <span className="time-pill-label">{label}</span>
            {children}
        </div>
    );
}

const EmptyHint = () => <span className="time-pill-empty">— 暂无数据 —</span>;

export const YearPills = memo(function YearPills({ years, activeYear, onSelectYear }) {
    return (
        <div className="time-nav-wrap">
            <PillsBar label="YEAR">
                {years.length === 0
                    ? <EmptyHint />
                    : years.map(y => (
                        <span
                            key={y}
                            className={`time-pill${y === activeYear ? ' active' : ''}`}
                            onClick={() => onSelectYear(y)}
                        >
                            {y}
                        </span>
                    ))
                }
            </PillsBar>
        </div>
    );
});

export const MonthPills = memo(function MonthPills({ months, activeMonth, onSelectMonth }) {
    return (
        <div className="time-nav-wrap month-pills">
            <PillsBar label="MON">
                {months.length === 0
                    ? <EmptyHint />
                    : months.map(m => (
                        <span
                            key={m}
                            className={`time-pill${m === activeMonth ? ' active' : ''}`}
                            onClick={() => onSelectMonth(m)}
                        >
                            {m.slice(5)}月
                        </span>
                    ))
                }
            </PillsBar>
        </div>
    );
});

