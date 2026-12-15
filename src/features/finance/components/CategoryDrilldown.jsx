// ============================================================
// Finance Pro — CategoryDrilldown 分类当月流水（Dashboard 就地展开）
// ------------------------------------------------------------
// 点排行榜不再跳走：这里直接列出所选分类当月的流水，
// 需要看全部时再通过「在账单明细中查看全部」带筛选跳转。
// ============================================================

import { memo } from 'react';
import { normalizeDate } from '../utils/stats';
import { muteColor } from '../utils/color';

/** 流水展示：支出显示 "-金额"，收入显示 "+金额"；负数（退款/冲销）反向显示 */
function fmtAmount(value, kind) {
    const n = Number(value) || 0;
    const sign = kind === 'income'
        ? (n < 0 ? '-' : '+')
        : (n < 0 ? '+' : '-');
    return `${sign}${Math.abs(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

const CategoryDrilldown = memo(function CategoryDrilldown({ category, drill, monthLabel, onOpenAll, cardRef, kind = 'expense' }) {
    if (!category) {
        return (
            <div className="card drill-card" ref={cardRef}>
                <div className="card-header">
                    <div className="title">分类明细</div>
                </div>
                <div className="drill-empty">点击左侧排行榜中的分类，查看当月流水</div>
            </div>
        );
    }

    return (
        <div className="card drill-card" ref={cardRef}>
            <div className="card-header">
                <div className="title">
                    <span className="drill-dot" style={{ background: muteColor(category.color) }} />
                    {category.name}
                </div>
                <span className="sub-label">{monthLabel} · {drill.count} 笔</span>
            </div>

            {drill.items.length === 0 ? (
                <div className="drill-empty">该分类本月暂无记录</div>
            ) : (
                <>
                    <div className="drill-list">
                        {drill.items.map(t => (
                            <div key={t.id} className="drill-row">
                                <span className="drill-date">{normalizeDate(t.date).slice(5, 10)}</span>
                                <span className="drill-desc" title={t.desc || ''}>{t.desc || '—'}</span>
                                <span className={`drill-amt${kind === 'income' ? ' income' : (Number(t.amount) || 0) < 0 ? ' refund' : ''}`}>
                                    {fmtAmount(t.amount, kind)}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="drill-foot">
                        <span>
                            合计 ¥{drill.total.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
                            {drill.count > drill.items.length && ` · 仅显示最近 ${drill.items.length} 笔`}
                        </span>
                        <button type="button" className="btn btn-outline btn-sm" onClick={onOpenAll}>
                            在账单明细中查看全部 →
                        </button>
                    </div>
                </>
            )}
        </div>
    );
});

export default CategoryDrilldown;
