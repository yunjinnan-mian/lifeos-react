// ============================================================
// Finance Pro — CategoryBoard 当月「分类排行 + 分类明细」两栏
// ------------------------------------------------------------
// 消费 / 收入各用一块：kind 决定统计口径（expense / income）与金额颜色。
//   左：分类排行（点击只切选中，不跳页）
//   右：选中分类的当月流水（与左卡等高、可滚动、底部可跳转明细）
// 抽成组件是为了两块结构完全一致，不复制一份逻辑。
// ============================================================

import { useState, useCallback, useMemo, useRef, useEffect, memo } from 'react';
import RankingList from './RankingList';
import CategoryDrilldown from './CategoryDrilldown';
import { getMonthCategoryRanking, getMonthCategoryTxs } from '../utils/stats';

const CategoryBoard = memo(function CategoryBoard({
    kind = 'expense',
    title,
    emptyText,
    monthLabel,
    month,
    txs,
    cats,
    total,
    onOpenAll,
}) {
    const [pickedCat, setPickedCat] = useState(null);

    const ranking = useMemo(
        () => getMonthCategoryRanking(txs, month, cats, { kind, limit: 8 }),
        [txs, month, cats, kind]
    );

    // 换月后原选中分类可能没有记录 → 自动回落到当月第一名
    const selectedCatId = useMemo(() => {
        if (pickedCat && ranking.some(r => r.catId === pickedCat)) return pickedCat;
        return ranking[0]?.catId || '';
    }, [pickedCat, ranking]);

    const selectedCategory = useMemo(
        () => ranking.find(r => r.catId === selectedCatId) || null,
        [ranking, selectedCatId]
    );

    const drill = useMemo(
        () => getMonthCategoryTxs(txs, month, selectedCatId, { kind, limit: 100 }),
        [txs, month, selectedCatId, kind]
    );

    // 明细面板高度对齐左侧排行卡片：直接写 CSS 变量，不经过 state，
    // 避免首帧先按内容撑高、再跳成固定高度。
    const gridRef = useRef(null);
    const rankCardRef = useRef(null);
    useEffect(() => {
        const grid = gridRef.current;
        const card = rankCardRef.current;
        if (!grid || !card) return undefined;
        const observer = new ResizeObserver(() => {
            grid.style.setProperty('--drill-h', `${card.offsetHeight}px`);
        });
        observer.observe(card);
        return () => observer.disconnect();
    }, []);

    // 窄屏（面板会堆到下方）点击排行后，把明细面板滚进视野
    const drillRef = useRef(null);
    const handleSelect = useCallback((catId) => {
        setPickedCat(catId);
        if (window.innerWidth <= 900) {
            requestAnimationFrame(() => {
                drillRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }
    }, []);

    return (
        <div className="month-bottom" ref={gridRef}>
            <div className="card" ref={rankCardRef}>
                <div className="card-header">
                    <div className="title">{title}</div>
                    <span className="sub-label">{monthLabel} · 点击查看明细</span>
                </div>
                <RankingList
                    items={ranking}
                    total={total}
                    activeCatId={selectedCatId}
                    onSelect={handleSelect}
                    emptyText={emptyText}
                />
            </div>

            <CategoryDrilldown
                category={selectedCategory}
                drill={drill}
                monthLabel={monthLabel}
                kind={kind}
                onOpenAll={() => onOpenAll?.(selectedCatId)}
                cardRef={drillRef}
            />
        </div>
    );
});

export default CategoryBoard;
