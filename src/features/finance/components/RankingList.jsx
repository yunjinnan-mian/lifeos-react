// ============================================================
// Finance Pro — RankingList 消费排行榜（当月 Top）
// ------------------------------------------------------------
// 纯展示组件：数据由 Dashboard 用 utils/stats.getMonthCategoryRanking
// 统一算好传入（口径与 KPI / 趋势图一致，已排除平账与调账）。
// 点击只在本页选中分类，由旁边的明细面板展示，不再强制跳转。
// ============================================================

import { memo } from 'react';
import { muteColor, readableTextColor } from '../utils/color';

function RankingList({ items, total, activeCatId, onSelect, emptyText = '本月暂无数据' }) {
    if (!items || items.length === 0) {
        return <div className="rank-empty">{emptyText}</div>;
    }

    return (
        <div className="rank-list">
            {items.map((item, idx) => {
                const pct = total > 0 ? (item.amount / total) * 100 : 0;
                const isActive = item.catId === activeCatId;
                // 分类色保留在柱/圆点上做区分；金额文字用同色相的加深变体保证可读
                const amountColor = readableTextColor(item.color, '#FFFDF6', 4.5);
                const barColor = muteColor(item.color);
                return (
                    <div
                        key={item.catId}
                        className={`rank-item${isActive ? ' active' : ''}`}
                        onClick={() => onSelect?.(item.catId)}
                        title={isActive ? '当前查看中' : `查看「${item.name}」本月明细`}
                    >
                        <div className="rank-idx">{idx + 1}</div>
                        <div className="rank-body">
                            <div className="rank-row">
                                <span className="rank-name">{item.name}</span>
                                <span className="rank-amount" style={{ color: amountColor }}>
                                    ¥{item.amount.toFixed(0)}
                                </span>
                            </div>
                            <div className="rank-track">
                                <div
                                    className="rank-fill"
                                    style={{ width: `${pct}%`, background: barColor }}
                                />
                            </div>
                            <div className="rank-meta">{pct.toFixed(1)}% · {item.count} 笔</div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export default memo(RankingList);

