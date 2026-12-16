// ============================================================
// Finance Pro — Details 账单明细
// 功能：查询层（搜索/筛选/排序）+ 双视图渲染
//   - 流水时间线：月 → 日（<details>）→ 笔，按日小计
//   - 对账单：每月一张原生 <table>，时间正序 + 累计净额
// 查询/分组/汇总都是纯函数（utils/detailsView），视图只负责画。
// ============================================================

import { useState, useMemo, useCallback, useRef, memo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFinance } from '../index';
import { getCatName, getCatMap, getDomainForCat } from '../utils/catMap';
import {
    TYPE_LABELS, compareTxAsc,
    buildFlowMonths, flattenFlowMonths, buildStatementMonths,
    fmtSignedMoney,
} from '../utils/detailsView';
import DetailsFlow from '../components/DetailsFlow';
import DetailsStatement from '../components/DetailsStatement';
import TxEditDialog from '../panels/TxEditDialog';

// ── 日期规范化 & 本地月份工具 ───────────────────────────────
// 微信 / 支付宝账单导出的日期既有 2026-03-05，也有 2026-3-5、2026/3/5，
// 还可能带时间。明细页的筛选、排序、显示、复制必须基于同一份规范化结果，
// 否则「3 月」筛选会漏掉未补零的流水，而用户完全看不出原因。
const pad2 = (n) => String(n).padStart(2, '0');
const DETAILS_VIEW_KEY = 'finance_details_view';

function normalizeDateStr(d) {
    if (!d) return '';
    const s = String(d).trim().replace(/\//g, '-').replace('T', ' ');
    const [datePart, ...rest] = s.split(/\s+/);
    const [y, m, day] = datePart.split('-');
    if (!/^\d{4}$/.test(y || '') || !m || !day) return s;
    return `${y}-${pad2(m)}-${pad2(day)}${rest.length ? ` ${rest.join(' ')}` : ''}`;
}

/** 本地时间的前/后 N 个月（YYYY-MM），避免 UTC 在月初取错月 */
function localMonthKey(offset = 0) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + offset);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

/** 来自总览页的月份可能未补零（2026-3），先统一成 YYYY-MM 再用于筛选 */
function normalizeMonthKey(m) {
    const s = String(m || '').replace(/\//g, '-').trim();
    const [y, mm] = s.split('-');
    if (!/^\d{4}$/.test(y || '') || !mm || !/^\d+$/.test(mm)) return '';
    return `${y}-${pad2(mm)}`;
}

const fmtNum = (n) => Number(n || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const EMPTY_STATEMENT = {
    months: [],
    totals: { inc: 0, exp: 0, net: 0, count: 0, otherCount: 0 },
    closing: 0,
};

/** 带符号金额：0 不显示正负号，避免出现「-0 / +0」 */
const signed = (n) => {
    const v = Number(n) || 0;
    if (v === 0) return '0';
    return `${v > 0 ? '+' : '-'}${fmtNum(Math.abs(v))}`;
};

// ── 复制配置弹窗（Portal）───────────────────────────────────
const COL_FIELDS = [
    { key: 'month', label: '月份' },
    { key: 'date', label: '日期' },
    { key: 'type', label: '类型' },
    { key: 'cat1', label: '一级分类' },
    { key: 'cat2', label: '二级分类' },
    { key: 'desc', label: '说明' },
    { key: 'amount', label: '金额' },
];

const CopyConfigPopover = memo(function CopyConfigPopover({ anchorEl, onClose, selectedCols, onToggleCol, selectedCount, totalCount, onClearSelection, onCopy }) {
    const panelRef = useRef(null);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    useEffect(() => {
        if (anchorEl) {
            const rect = anchorEl.getBoundingClientRect();
            setPos({ top: rect.bottom + 4, left: Math.max(0, rect.right - 220) });
        }
    }, [anchorEl]);

    // Esc 优先关闭浮层：捕获阶段拦下并阻止冒泡，避免触发全局「Esc 折叠侧栏」
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [onClose]);

    useEffect(() => {
        const handler = (e) => {
            if (panelRef.current && !panelRef.current.contains(e.target) && e.target !== anchorEl) {
                onClose();
            }
        };
        const timer = setTimeout(() => document.addEventListener('mousedown', handler), 0);
        return () => { clearTimeout(timer); document.removeEventListener('mousedown', handler); };
    }, [onClose, anchorEl]);

    const dropdownStyle = {
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        zIndex: 9999,
        minWidth: 200,
    };

    return createPortal(
<div className="filter-dropdown copy-config-popover fd-portal" ref={panelRef} style={dropdownStyle}>
            <div className="filter-section">
                <div className="filter-label">复制字段</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {COL_FIELDS.map(f => (
                        <label key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-main)' }}>
                            <input
                                type="checkbox"
                                checked={selectedCols.has(f.key)}
                                onChange={() => onToggleCol(f.key)}
                                style={{ accentColor: 'var(--primary)' }}
                            />
                            {f.label}
                        </label>
                    ))}
                </div>
            </div>
            <div className="filter-section">
                <div className="filter-label">选择范围</div>
                <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>
                    {selectedCount > 0 ? `已选 ${selectedCount} 条` : `当前筛选全部 ${totalCount} 条`}
                </span>
            </div>
            <div className="filter-actions">
                <button className="btn btn-outline btn-sm" onClick={() => { onClearSelection(); }}>清除选择</button>
                <button className="btn btn-primary btn-sm" onClick={() => { onCopy(); onClose(); }}>确定复制</button>
            </div>
        </div>,
        document.body
    );
});

// ── 表头筛选下拉组件（Portal 到 body，避免 overflow:hidden 裁剪）──
const FilterDropdown = memo(function FilterDropdown({ anchorEl, onClose, options, filterState, onApply, type }) {
    const [local, setLocal] = useState(() => {
        // 深拷贝，特别是数组类型
        const s = {};
        for (const k of Object.keys(filterState)) {
            s[k] = Array.isArray(filterState[k]) ? [...filterState[k]] : filterState[k];
        }
        return s;
    });
    const panelRef = useRef(null);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    useEffect(() => {
        if (anchorEl) {
            const rect = anchorEl.getBoundingClientRect();
            setPos({ top: rect.bottom + 4, left: Math.max(0, rect.left - 100) });
        }
    }, [anchorEl]);

    // Esc 优先关闭下拉：捕获阶段拦下并阻止冒泡，避免触发全局「Esc 折叠侧栏」
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [onClose]);

    // 点击外部关闭
    useEffect(() => {
        const handler = (e) => {
            if (panelRef.current && !panelRef.current.contains(e.target) && e.target !== anchorEl && !anchorEl?.contains(e.target)) {
                onClose();
            }
        };
        const timer = setTimeout(() => document.addEventListener('mousedown', handler), 0);
        return () => { clearTimeout(timer); document.removeEventListener('mousedown', handler); };
    }, [onClose, anchorEl]);

    const handleApply = () => {
        onApply(local);
        onClose();
    };

    const handleClear = () => {
        // 清除：数组字段设为空数组，标量字段设为空字符串
        const cleared = {};
        for (const k of Object.keys(local)) {
            cleared[k] = Array.isArray(local[k]) ? [] : '';
        }
        onApply(cleared);
        onClose();
    };

    const dropdownStyle = {
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        zIndex: 9999,
    };

    // ── 日期筛选：月份多选 + 日输入 ──
    if (type === 'date') {
        const monthsList = (options?.months || []);

        const toggleMonth = (m) => {
            setLocal(l => {
                const cur = l.dateMonth || [];
                if (cur.includes(m)) {
                    return { ...l, dateMonth: cur.filter(x => x !== m) };
                } else {
                    return { ...l, dateMonth: [...cur, m] };
                }
            });
        };
        const selectAllMonths = () => setLocal(l => ({ ...l, dateMonth: [...monthsList] }));
        const deselectAllMonths = () => setLocal(l => ({ ...l, dateMonth: [] }));

        return createPortal(
            <div className="filter-dropdown fd-portal" ref={panelRef} style={{ ...dropdownStyle, minWidth: 220 }}>
                <div className="filter-section">
                    <div className="filter-label">按月份（可多选）</div>
                    <div className="multi-check-list">
                        <div className="multi-check-actions">
                            <button className="btn btn-outline btn-xs" onClick={selectAllMonths}>全选</button>
                            <button className="btn btn-outline btn-xs" onClick={deselectAllMonths}>取消</button>
                        </div>
                        <div className="multi-check-options">
                            {monthsList.map(m => (
                                <label key={m} className="multi-check-item">
                                    <input
                                        type="checkbox"
                                        checked={(local.dateMonth || []).includes(m)}
                                        onChange={() => toggleMonth(m)}
                                        style={{ accentColor: 'var(--primary)' }}
                                    />
                                    <span>{m}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="filter-section">
                    <div className="filter-label">按日期（日）</div>
                    <input
                        type="number"
                        className="form-control"
                        style={{ height: 32, fontSize: 12, width: '100%' }}
                        placeholder="如 15"
                        min={1} max={31}
                        value={local.dateDay || ''}
                        onChange={e => setLocal(l => ({ ...l, dateDay: e.target.value }))}
                    />
                </div>
                <div className="filter-actions">
                    <button className="btn btn-outline btn-sm" onClick={handleClear}>清除</button>
                    <button className="btn btn-primary btn-sm" onClick={handleApply}>应用</button>
                </div>
            </div>,
            document.body
        );
    }

    // ── 金额筛选 ──
    if (type === 'amount') {
        return createPortal(
            <div className="filter-dropdown fd-portal" ref={panelRef} style={{ ...dropdownStyle, minWidth: 180 }}>
                <div className="filter-section">
                    <div className="filter-label">最小金额</div>
                    <input
                        type="number"
                        className="form-control"
                        style={{ height: 32, fontSize: 12, width: '100%' }}
                        placeholder="0"
                        value={local.amountMin || ''}
                        onChange={e => setLocal(l => ({ ...l, amountMin: e.target.value }))}
                    />
                </div>
                <div className="filter-section">
                    <div className="filter-label">最大金额</div>
                    <input
                        type="number"
                        className="form-control"
                        style={{ height: 32, fontSize: 12, width: '100%' }}
                        placeholder="999999"
                        value={local.amountMax || ''}
                        onChange={e => setLocal(l => ({ ...l, amountMax: e.target.value }))}
                    />
                </div>
                <div className="filter-actions">
                    <button className="btn btn-outline btn-sm" onClick={handleClear}>清除</button>
                    <button className="btn btn-primary btn-sm" onClick={handleApply}>应用</button>
                </div>
            </div>,
            document.body
        );
    }

    // ── 文本筛选 ──
    if (type === 'text') {
        return createPortal(
            <div className="filter-dropdown fd-portal" ref={panelRef} style={{ ...dropdownStyle, minWidth: 160 }}>
                <div className="filter-section">
                    <input
                        type="text"
                        className="form-control"
                        style={{ height: 32, fontSize: 12 }}
                        placeholder="筛选..."
                        value={local.value || ''}
                        onChange={e => setLocal({ value: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') { handleApply(); } }}
                    />
                </div>
                <div className="filter-actions">
                    <button className="btn btn-outline btn-sm" onClick={handleClear}>清除</button>
                    <button className="btn btn-primary btn-sm" onClick={handleApply}>应用</button>
                </div>
            </div>,
            document.body
        );
    }

    // ── 多选（类型/一级/二级）──
    // options 可能是字符串数组或 {id, name} 对象数组
    const isObjOpts = options && options.length > 0 && typeof options[0] === 'object';
    const flatOpts = isObjOpts
        ? options
        : (options || []).map(o => ({ id: o, name: o }));

    const selectedArr = local.value || [];

    const toggleItem = (id) => {
        setLocal(l => {
            const cur = l.value || [];
            if (cur.includes(id)) {
                return { ...l, value: cur.filter(x => x !== id) };
            } else {
                return { ...l, value: [...cur, id] };
            }
        });
    };
    const selectAll = () => setLocal(l => ({ ...l, value: flatOpts.map(o => o.id) }));
    const deselectAll = () => setLocal(l => ({ ...l, value: [] }));

    return createPortal(
        <div className="filter-dropdown fd-portal" ref={panelRef} style={{ ...dropdownStyle, minWidth: 180 }}>
            <div className="filter-section">
                <div className="multi-check-list">
                    <div className="multi-check-actions">
                        <button className="btn btn-outline btn-xs" onClick={selectAll}>全选</button>
                        <button className="btn btn-outline btn-xs" onClick={deselectAll}>取消</button>
                    </div>
                    <div className="multi-check-options">
                        {flatOpts.map(opt => (
                            <label key={opt.id} className="multi-check-item">
                                <input
                                    type="checkbox"
                                    checked={selectedArr.includes(opt.id)}
                                    onChange={() => toggleItem(opt.id)}
                                    style={{ accentColor: 'var(--primary)' }}
                                />
                                <span>{opt.name}</span>
                            </label>
                        ))}
                    </div>
                </div>
            </div>
            <div className="filter-actions">
                <button className="btn btn-outline btn-sm" onClick={handleClear}>清除</button>
                <button className="btn btn-primary btn-sm" onClick={handleApply}>应用</button>
            </div>
        </div>,
        document.body
    );
});

// ── 筛选触发器（工具栏里的漏斗按钮）────────────────────────
const FilterTrigger = memo(function FilterTrigger({ label, filterType, filterState, filterOptions, onApply, isFiltered }) {
    const [open, setOpen] = useState(false);
    const btnRef = useRef(null);

    return (
        <div className="filter-trigger-wrap">
            <button
                type="button"
                ref={btnRef}
                className={`filter-trigger${isFiltered ? ' is-filtered' : ''}`}
                onClick={() => setOpen(v => !v)}
                aria-expanded={open}
                title={`筛选${label}`}
            >
                <i className={isFiltered ? 'ri-filter-fill' : 'ri-filter-line'} />
                <span>{label}</span>
            </button>
            {open && (
                <FilterDropdown
                    anchorEl={btnRef.current}
                    onClose={() => setOpen(false)}
                    type={filterType}
                    options={filterOptions}
                    filterState={filterState}
                    onApply={onApply}
                />
            )}
        </div>
    );
});

const Details = memo(function Details({ initialFilter }) {
    const { data, updateTxWithAccount, delTx, showToast, loadYear, loadAllYears } = useFinance();

    // ── 筛选状态 ─────────────────────────────────────────
    const [filterKey, setFilterKey] = useState('');        // 全局搜索（说明列文本）
    const [sortDesc, setSortDesc] = useState(true);
    const [amountSortDir, setAmountSortDir] = useState(null); // null | 'desc' | 'asc'

    // 呈现方式：流水时间线 / 对账单；记住上次选择，日常不必反复切
    const [viewMode, setViewMode] = useState(() => {
        try {
            const fromQuery = new URLSearchParams(window.location.search).get('view');
            if (fromQuery === 'statement' || fromQuery === 'flow') return fromQuery;
            return localStorage.getItem(DETAILS_VIEW_KEY) === 'statement' ? 'statement' : 'flow';
        } catch {
            return 'flow';
        }
    });
    useEffect(() => {
        try {
            localStorage.setItem(DETAILS_VIEW_KEY, viewMode);
            // 同步 ?view，避免切换后刷新又被旧的深链参数改回去
            const url = new URL(window.location.href);
            if (viewMode === 'statement') url.searchParams.set('view', 'statement');
            else url.searchParams.delete('view');
            window.history.replaceState(null, '', url);
        } catch { /* 隐私模式忽略 */ }
    }, [viewMode]);

    // 选择模式：平时不占 checkbox 列；进入后才在行首出现勾选框
    const [selectionMode, setSelectionMode] = useState(false);
    const [collapsedDays, setCollapsedDays] = useState(() => new Set());

    // 各列筛选状态（dateMonth/type/cat1/cat2 均为多选数组；dateYear 由快捷视角使用）
    // 从总览页「在账单明细中查看全部」跳转时会带上 { cat2, month }：
    // Details 每次进入都重新挂载，所以在初始化时读取一次即可，不需要
    // 在 effect 里再同步一次状态。
    const [colFilters, setColFilters] = useState(() => ({
        dateYear: '',
        dateMonth: initialFilter?.month ? [normalizeMonthKey(initialFilter.month)].filter(Boolean) : [],
        dateDay: '',
        type: initialFilter?.type ? [initialFilter.type] : [],
        cat1: [],
        cat2: initialFilter?.cat2 ? [initialFilter.cat2] : [],
        desc: '',
        amountMin: '',
        amountMax: '',
    }));

    // 从总览页「在账单明细中查看全部」跳转时，目标年份可能还没加载：
    // 先拉取该年份，再应用月份筛选，避免进来是空列表。
    useEffect(() => {
        const month = initialFilter?.month;
        if (!month) return;
        const year = normalizeMonthKey(month).slice(0, 4);
        if (/^\d{4}$/.test(year)) loadYear?.(year);
    }, [initialFilter, loadYear]);

    // 编辑状态（原生 <dialog>）
    const [editingTx, setEditingTx] = useState(null);
    const [editFormData, setEditFormData] = useState({ date: '', cat2: '', desc: '', amount: 0 });
    const [saving, setSaving] = useState(false);

    // 复制配置状态
    const [copyConfigOpen, setCopyConfigOpen] = useState(false);
    const [selectedCols, setSelectedCols] = useState(new Set(['month', 'desc', 'amount']));
    const [selectedTxIds, setSelectedTxIds] = useState(() => new Set()); // 空集 = 未选；复制默认当前筛选全部
    const copyBtnRef = useRef(null);
    const searchInputRef = useRef(null);

    // ── 搜索防抖 ─────────────────────────────────────────
    const [searchInput, setSearchInput] = useState('');
    const debounceRef = useRef(null);
    const handleSearchChange = useCallback((e) => {
        const val = e.target.value;
        setSearchInput(val);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => setFilterKey(val), 120);
    }, []);

    const handleSearchKeyDown = useCallback((e) => {
        if (e.key === 'Enter') {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            setFilterKey(searchInput);
            return;
        }
        // 只清空搜索，不把 Esc 让给全局「折叠侧栏」
        if (e.key === 'Escape') {
            e.stopPropagation();
            if (searchInput) {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                setSearchInput('');
                setFilterKey('');
            } else {
                e.currentTarget.blur();
            }
        }
    }, [searchInput]);

    const handleClearSearch = useCallback(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setSearchInput('');
        setFilterKey('');
        searchInputRef.current?.focus();
    }, []);

    // 卸载时清掉未触发的防抖定时器
    useEffect(() => () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
    }, []);

    // `/` 快速聚焦搜索（正在输入时不抢键）
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            const ae = document.activeElement;
            const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable);
            if (typing) return;
            e.preventDefault();
            searchInputRef.current?.focus();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // ── 日期规范化 + 分类索引 ─────────────────────────────
    // 筛选 / 排序 / 复制 / 展示共用同一份规范化日期，避免不同来源的日期格式
    // 让同一笔账在某些月份筛选里「消失」。
    const txs = useMemo(
        () => data.txs.map(t => {
            const nd = normalizeDateStr(t.date);
            return nd === t.date ? t : { ...t, date: nd };
        }),
        [data.txs]
    );
    const catById = useMemo(() => new Map(data.cats.map(c => [c.id, c])), [data.cats]);
    const catNameById = useMemo(() => new Map(data.cats.map(c => [c.id, c.name])), [data.cats]);


    // ── 提取各列唯一值（用于筛选下拉选项）────────────
    const filterOptions = useMemo(() => {
        const monthsSet = new Set();
        const typeSet = new Set();
        const cat1Set = new Set();
        const cat2Map = new Map(); // id → name

        txs.forEach(t => {
            if (t.date) {
                const m = t.date.slice(0, 7); // YYYY-MM
                if (/^\d{4}-\d{2}$/.test(m)) monthsSet.add(m);
            }
            if (t.type) typeSet.add(t.type);
            if (t.cat1) cat1Set.add(t.cat1);
            if (t.cat2) cat2Map.set(t.cat2, getCatName(data.cats, t.cat2));
        });

        return {
            months: [...monthsSet].sort().reverse(),
            types: [...typeSet].sort(),
            cat1s: [...cat1Set].sort(),
            cat2s: [...cat2Map.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ id, name })),
        };
    }, [txs, data.cats]);

    // 类型筛选下拉显示中文；保留原值作为 id，筛选逻辑仍按 income/expense 判断
    const typeFilterOptions = useMemo(
        () => filterOptions.types.map(t => ({ id: t, name: TYPE_LABELS[t] || t })),
        [filterOptions.types]
    );

    // ── 筛选（只做过滤，排序交给各视图）─────────────────
    const matchedTxs = useMemo(() => {
        const q = filterKey.trim().toLowerCase();
        return txs.filter(t => {
            // 全局搜索：说明 / 一级 / 二级名称 / 类型中文 / 日期 / 金额绝对值
            if (q) {
                const absAmt = Math.abs(Number(t.amount) || 0);
                const hay = [
                    t.desc || '',
                    t.cat1 || '',
                    catNameById.get(t.cat2) || '',
                    TYPE_LABELS[t.type] || '',
                    t.date || '',
                    String(absAmt),
                    fmtNum(absAmt),
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            // 日期 - 年份（由快捷视角写入）
            if (colFilters.dateYear && !(t.date || '').startsWith(colFilters.dateYear)) return false;
            // 日期 - 月份筛选（多选数组）
            if (colFilters.dateMonth.length > 0) {
                const m = (t.date || '').slice(0, 7);
                if (!colFilters.dateMonth.includes(m)) return false;
            }
            // 日期 - 日筛选
            if (colFilters.dateDay) {
                const day = String(colFilters.dateDay).padStart(2, '0');
                if (!t.date || t.date.slice(8, 10) !== day) return false;
            }
            // 类型筛选（多选数组）
            if (colFilters.type.length > 0 && !colFilters.type.includes(t.type)) return false;
            // 一级分类（多选数组）
            if (colFilters.cat1.length > 0 && !colFilters.cat1.includes(t.cat1)) return false;
            // 二级分类（多选数组）
            if (colFilters.cat2.length > 0 && !colFilters.cat2.includes(t.cat2)) return false;
            // 说明筛选
            if (colFilters.desc && !(t.desc || '').toLowerCase().includes(colFilters.desc.toLowerCase())) return false;
            // 金额范围：按绝对值比较，退款（负数）也能按额度筛出来
            const absAmt = Math.abs(Number(t.amount) || 0);
            if (colFilters.amountMin !== '' && absAmt < parseFloat(colFilters.amountMin)) return false;
            if (colFilters.amountMax !== '' && absAmt > parseFloat(colFilters.amountMax)) return false;
            return true;
        });
    }, [txs, filterKey, colFilters, catNameById]);

    const totalMatched = matchedTxs.length;

    // 流水视图：跟随用户的排序（时间 / 金额）
    const flowTxs = useMemo(() => {
        if (viewMode !== 'flow') return [];
        const list = [...matchedTxs];
        list.sort((a, b) => {
            if (amountSortDir) {
                const diff = Math.abs(Number(b.amount) || 0) - Math.abs(Number(a.amount) || 0);
                if (diff !== 0) return amountSortDir === 'desc' ? diff : -diff;
                return -compareTxAsc(a, b);
            }
            return sortDesc ? -compareTxAsc(a, b) : compareTxAsc(a, b);
        });
        return list;
    }, [viewMode, matchedTxs, sortDesc, amountSortDir]);

    // 对账单视图：始终时间正序，累计净额才有意义
    const statementTxs = useMemo(
        () => (viewMode === 'statement' ? [...matchedTxs].sort(compareTxAsc) : []),
        [viewMode, matchedTxs]
    );

    const viewTxs = viewMode === 'statement' ? statementTxs : flowTxs;

    // ── 当前结果摘要（明细页的“结论”）─────────────────────
    const summary = useMemo(() => {
        let inc = 0, exp = 0, incCount = 0, expCount = 0, other = 0;
        let maxAmt = 0, maxDesc = '';
        let minDay = '', maxDay = '';
        matchedTxs.forEach(t => {
            const amt = Number(t.amount) || 0;
            if (t.type === 'income') { inc += amt; incCount += 1; }
            else if (t.type === 'expense') { exp += amt; expCount += 1; }
            else other += 1;
            // “单笔最大”只看收支本身：转账/平账不是消费或收入，混进来会误导
            if ((t.type === 'income' || t.type === 'expense') && Math.abs(amt) > Math.abs(maxAmt)) {
                maxAmt = amt;
                maxDesc = t.desc || '';
            }
            const d = (t.date || '').slice(0, 10);
            if (d) {
                if (!minDay || d < minDay) minDay = d;
                if (!maxDay || d > maxDay) maxDay = d;
            }
        });
        const dayCount = minDay && maxDay
            ? Math.floor((new Date(maxDay) - new Date(minDay)) / 86400000) + 1
            : 0;
        const bal = inc - exp;
        return { inc, exp, bal, incCount, expCount, other, maxAmt, maxDesc, dayCount };
    }, [matchedTxs]);

    // ── 视图分组 ─────────────────────────────────────────
    const flowMonths = useMemo(
        () => (viewMode === 'flow' ? buildFlowMonths(flowTxs) : []),
        [viewMode, flowTxs]
    );
    // 按金额排序时不做“月/日分组”（否则同一天会被拆成多段）；
    // 改成一张平铺的金额榜，由 FlowView 的 flat 分支渲染。
    const flowItems = useMemo(() => {
        if (viewMode !== 'flow') return [];
        if (amountSortDir) {
            const dayMax = flowTxs.reduce((m, t) => Math.max(m, Math.abs(Number(t.amount) || 0)), 0);
            return [{ type: 'flat', key: 'flat', txs: flowTxs, dayMax }];
        }
        return flattenFlowMonths(flowMonths);
    }, [viewMode, flowMonths, flowTxs, amountSortDir]);
    const statement = useMemo(
        () => (viewMode === 'statement' ? buildStatementMonths(statementTxs) : EMPTY_STATEMENT),
        [viewMode, statementTxs]
    );
    const flowDayKeys = useMemo(
        () => flowMonths.flatMap(m => m.days.map(d => d.key)),
        [flowMonths]
    );

    // ── 筛选状态：可见的 chips + 快捷视角 ─────────────────
    const hasDateFilter = !!colFilters.dateYear
        || colFilters.dateMonth.length > 0
        || !!colFilters.dateDay;
    const hasTypeFilter = colFilters.type.length > 0;
    const hasCat1Filter = colFilters.cat1.length > 0;
    const hasCat2Filter = colFilters.cat2.length > 0;
    const hasDescFilter = !!colFilters.desc;
    const hasAmountFilter = colFilters.amountMin !== '' || colFilters.amountMax !== '';
    const hasAnyFilter = !!filterKey || hasDateFilter || hasTypeFilter || hasCat1Filter || hasCat2Filter || hasDescFilter || hasAmountFilter;

    const clearAllFilters = useCallback(() => {
        setColFilters({
            dateYear: '', dateMonth: [], dateDay: '',
            type: [], cat1: [], cat2: [],
            desc: '', amountMin: '', amountMax: '',
        });
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setSearchInput('');
        setFilterKey('');
    }, []);

    const removeArrayFilter = useCallback((field, value) => {
        setColFilters(prev => ({ ...prev, [field]: prev[field].filter(v => v !== value) }));
    }, []);

    const clearDateFilter = useCallback(() => {
        setColFilters(prev => ({ ...prev, dateYear: '', dateMonth: [], dateDay: '' }));
    }, []);

    const quickViews = useMemo(() => {
        const thisMonth = localMonthKey(0);
        const lastMonth = localMonthKey(-1);
        const thisYear = String(new Date().getFullYear());
        const noYear = !colFilters.dateYear;
        const noDay = !colFilters.dateDay;
        return [
            {
                key: 'thisMonth', label: '本月',
                active: noYear && noDay && colFilters.dateMonth.length === 1 && colFilters.dateMonth[0] === thisMonth,
                apply: () => {
                    loadYear?.(thisMonth.slice(0, 4));
                    setColFilters(prev => ({ ...prev, dateYear: '', dateMonth: [thisMonth], dateDay: '' }));
                },
            },
            {
                key: 'lastMonth', label: '上月',
                active: noYear && noDay && colFilters.dateMonth.length === 1 && colFilters.dateMonth[0] === lastMonth,
                apply: () => {
                    loadYear?.(lastMonth.slice(0, 4));
                    setColFilters(prev => ({ ...prev, dateYear: '', dateMonth: [lastMonth], dateDay: '' }));
                },
            },
            {
                key: 'thisYear', label: '今年',
                active: colFilters.dateYear === thisYear && colFilters.dateMonth.length === 0 && noDay,
                apply: () => {
                    loadYear?.(thisYear);
                    setColFilters(prev => ({ ...prev, dateYear: thisYear, dateMonth: [], dateDay: '' }));
                },
            },
            {
                key: 'all', label: '全部日期',
                active: noYear && noDay && colFilters.dateMonth.length === 0,
                apply: () => {
                    // “全部日期”跨所有年份：显式点它时才把所有年份拉全
                    loadAllYears?.();
                    clearDateFilter();
                },
            },
        ];
    }, [colFilters, clearDateFilter, loadYear, loadAllYears]);

    const filterChips = useMemo(() => {
        const chips = [];
        if (colFilters.dateYear) {
            chips.push({ key: 'year', label: `${colFilters.dateYear}年`, remove: () => setColFilters(prev => ({ ...prev, dateYear: '' })) });
        }
        colFilters.dateMonth.forEach(m => {
            const [y, mm] = m.split('-');
            chips.push({
                key: `month:${m}`,
                label: `${y}年${Number(mm)}月`,
                remove: () => removeArrayFilter('dateMonth', m),
            });
        });
        if (colFilters.dateDay) {
            chips.push({ key: 'day', label: `${Number(colFilters.dateDay)}日`, remove: () => setColFilters(prev => ({ ...prev, dateDay: '' })) });
        }
        colFilters.type.forEach(v => {
            chips.push({ key: `type:${v}`, label: TYPE_LABELS[v] || v, remove: () => removeArrayFilter('type', v) });
        });
        colFilters.cat1.forEach(v => {
            chips.push({ key: `cat1:${v}`, label: v, remove: () => removeArrayFilter('cat1', v) });
        });
        colFilters.cat2.forEach(id => {
            const cat = catById.get(id);
            chips.push({
                key: `cat2:${id}`,
                label: cat ? `${cat.icon} ${cat.name}` : getCatName(data.cats, id),
                remove: () => removeArrayFilter('cat2', id),
            });
        });
        if (colFilters.desc) {
            chips.push({ key: 'desc', label: `说明含「${colFilters.desc}」`, remove: () => setColFilters(prev => ({ ...prev, desc: '' })) });
        }
        if (hasAmountFilter) {
            chips.push({
                key: 'amount',
                label: `金额 ${colFilters.amountMin || '0'} ~ ${colFilters.amountMax || '∞'}`,
                remove: () => setColFilters(prev => ({ ...prev, amountMin: '', amountMax: '' })),
            });
        }
        if (filterKey) {
            chips.push({
                key: 'search',
                label: `搜索「${filterKey}」`,
                remove: () => { setSearchInput(''); setFilterKey(''); },
            });
        }
        return chips;
    }, [colFilters, catById, data.cats, filterKey, hasAmountFilter, removeArrayFilter]);


    // ── 排序 / 折叠控制 ──────────────────────────────────
    const sortLabel = amountSortDir === 'desc' ? '金额从大到小'
        : amountSortDir === 'asc' ? '金额从小到大'
        : sortDesc ? '时间从新到旧' : '时间从旧到新';

    const cycleSort = useCallback(() => {
        if (!amountSortDir) {
            if (sortDesc) setSortDesc(false);
            else setAmountSortDir('desc');
        } else if (amountSortDir === 'desc') {
            setAmountSortDir('asc');
        } else {
            setAmountSortDir(null);
            setSortDesc(true);
        }
    }, [amountSortDir, sortDesc]);

    const allDaysCollapsed = flowDayKeys.length > 0 && flowDayKeys.every(k => collapsedDays.has(k));
    const toggleCollapseAll = useCallback(() => {
        setCollapsedDays(allDaysCollapsed ? new Set() : new Set(flowDayKeys));
    }, [allDaysCollapsed, flowDayKeys]);

    const handleToggleDay = useCallback((dayKey, open) => {
        setCollapsedDays(prev => {
            const next = new Set(prev);
            if (open) next.delete(dayKey);
            else next.add(dayKey);
            return next;
        });
    }, []);

    // ── 编辑（原生 <dialog>）───────────────────────────────
    const handleStartEdit = useCallback((tx) => {
        setEditingTx(tx);
        setEditFormData({
            date: tx.date || '',
            cat2: tx.cat2 || '',
            desc: tx.desc || '',
            amount: tx.amount ?? 0,
        });
    }, []);

    const handleCloseEdit = useCallback(() => {
        setEditingTx(null);
        setEditFormData({ date: '', cat2: '', desc: '', amount: 0 });
        setSaving(false);
    }, []);

    const handleEditChange = useCallback((patch) => {
        setEditFormData(prev => ({ ...prev, ...patch }));
    }, []);

    const handleSaveEdit = useCallback(async () => {
        if (!editingTx || saving) return;
        const catId = editFormData.cat2;
        const newCat = data.cats.find(c => c.id === catId);
        if (!catId || (!newCat && !catId.startsWith('平账'))) {
            showToast('请选择分类', 'error');
            return;
        }
        const newAmount = parseFloat(editFormData.amount);
        if (!Number.isFinite(newAmount)) {
            showToast('金额格式不正确', 'error');
            return;
        }

        const newType = (() => {
            if (editingTx.type === 'transfer' && catId === editingTx.cat2) return 'transfer';
            if (catId === '平账收入' || catId === '平账支出') return 'adjust';
            return newCat?.type || editingTx.type;
        })();
        const catMap = getCatMap(data.cats);
        const updatedTx = {
            ...editingTx,
            type: newType,
            ...(catId === '平账收入' ? { diffDir: 'inc' } : {}),
            ...(catId === '平账支出' ? { diffDir: 'exp' } : {}),
            date: editFormData.date ? editFormData.date.replace('T', ' ') : editingTx.date,
            desc: editFormData.desc,
            cat2: catId,
            cat1: catMap[catId] || '其他',
            amount: newAmount,
            domain: getDomainForCat(data.cats, catId),
        };

        setSaving(true);
        try {
            await updateTxWithAccount(editingTx, updatedTx);
            showToast('修改成功');
            handleCloseEdit();
        } catch {
            // 失败提示由数据层负责；保留弹窗，方便用户重试
        } finally {
            setSaving(false);
        }
    }, [editingTx, editFormData, data.cats, saving, updateTxWithAccount, showToast, handleCloseEdit]);

    const handleDelete = useCallback(async (tx) => {
        if (!tx) return;
        if (!window.confirm('确定删除该交易？')) return;
        setSaving(true);
        try {
            await delTx(tx);
            showToast('交易已删除');
            handleCloseEdit();
        } catch {
            // 数据层已提示
        } finally {
            setSaving(false);
        }
    }, [delTx, showToast, handleCloseEdit]);

    // ── 复制：TSV（Excel 直接按列粘贴）+ 表头 ────────────────
    const executeCopy = useCallback(async (requireSelection = false) => {
        if (requireSelection && selectedTxIds.size === 0) {
            showToast('请先选择要复制的流水', 'error');
            return;
        }
        const targets = selectedTxIds.size > 0
            ? viewTxs.filter(t => selectedTxIds.has(t.id))
            : viewTxs;
        if (targets.length === 0) {
            showToast('没有可复制的内容');
            return;
        }
        const order = COL_FIELDS.map(f => f.key).filter(k => selectedCols.has(k));
        if (order.length === 0) {
            showToast('请至少勾选一个复制字段');
            return;
        }
        const valueOf = (t, key) => {
            switch (key) {
                case 'month': return (t.date || '').slice(0, 7);
                case 'date': return (t.date || '').slice(0, 10);
                case 'type': return TYPE_LABELS[t.type] || t.type || '';
                case 'cat1': return t.cat1 || '';
                case 'cat2': return catNameById.get(t.cat2) || getCatName(data.cats, t.cat2);
                case 'desc': return t.desc || '';
                case 'amount': return Number(t.amount) || 0;
                default: return '';
            }
        };
        const header = COL_FIELDS.filter(f => selectedCols.has(f.key)).map(f => f.label).join('\t');
        const lines = targets.map(t =>
            order.map(k => String(valueOf(t, k)).replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')
        );
        try {
            await navigator.clipboard.writeText([header, ...lines].join('\n'));
            showToast(`已复制 ${targets.length} 条记录（含表头）`);
        } catch {
            showToast('复制失败，请手动复制');
        }
    }, [viewTxs, selectedCols, selectedTxIds, showToast, catNameById, data.cats]);

    // ── 选择回调 ─────────────────────────────────────────
    const handleToggleRow = useCallback((txId) => {
        setSelectedTxIds(prev => {
            const next = new Set(prev);
            if (next.has(txId)) next.delete(txId);
            else next.add(txId);
            return next;
        });
    }, []);

    const handleSelectAllToggle = useCallback(() => {
        setSelectedTxIds(prev => (
            prev.size === matchedTxs.length
                ? new Set()
                : new Set(matchedTxs.map(t => t.id))
        ));
    }, [matchedTxs]);

    const handleToggleCol = useCallback((key) => {
        setSelectedCols(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const handleClearSelection = useCallback(() => {
        setSelectedTxIds(new Set());
    }, []);

    const toggleSelectionMode = useCallback(() => {
        if (selectionMode) setSelectedTxIds(new Set());
        setSelectionMode(v => !v);
    }, [selectionMode]);

    const selectedCount = matchedTxs.reduce((n, t) => n + (selectedTxIds.has(t.id) ? 1 : 0), 0);
    const selectedTotal = matchedTxs.reduce((sum, t) => {
        if (!selectedTxIds.has(t.id)) return sum;
        const amt = Number(t.amount) || 0;
        if (t.type === 'income') return sum + amt;
        if (t.type === 'expense') return sum - amt;
        return sum;
    }, 0);

    // 筛选条件变化后，旧选择可能已经不可见：清空，避免“已选数量”与列表不一致
    useEffect(() => {
        setSelectedTxIds(new Set());
    }, [filterKey, colFilters]);

    // ── 各列筛选应用回调（多选字段使用数组）────────────
    const handleDateFilterApply = useCallback((f) => {
        setColFilters(prev => ({
            ...prev,
            // 日期下拉只处理“月/日”；应用时清掉快捷视角写入的年份，避免叠加出空结果
            dateYear: '',
            dateMonth: Array.isArray(f.dateMonth) ? f.dateMonth : [],
            dateDay: f.dateDay || '',
        }));
    }, []);
    const handleTypeFilterApply = useCallback((f) => {
        setColFilters(prev => ({ ...prev, type: Array.isArray(f.value) ? f.value : [] }));
    }, []);
    const handleCat1FilterApply = useCallback((f) => {
        setColFilters(prev => ({ ...prev, cat1: Array.isArray(f.value) ? f.value : [] }));
    }, []);
    const handleCat2FilterApply = useCallback((f) => {
        setColFilters(prev => ({ ...prev, cat2: Array.isArray(f.value) ? f.value : [] }));
    }, []);
    const handleDescFilterApply = useCallback((f) => {
        setColFilters(prev => ({ ...prev, desc: f.value || '' }));
    }, []);
    const handleAmountFilterApply = useCallback((f) => {
        setColFilters(prev => ({ ...prev, amountMin: f.amountMin || '', amountMax: f.amountMax || '' }));
    }, []);

    const resetKey = useMemo(
        () => `${viewMode}|${filterKey}|${JSON.stringify(colFilters)}|${amountSortDir || ''}|${sortDesc}`,
        [viewMode, filterKey, colFilters, amountSortDir, sortDesc]
    );

    return (
        <div className="details-page">
            <div id="details" className="card details-card">
                <div className="details-toolbar">
                    <div className="details-toolbar-top">
                        <div className="title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span>收支明细</span>
                            <span className="details-count">共 {totalMatched} 笔</span>
                        </div>
                        <div className="details-tools">
                            <div className="view-switch" role="group" aria-label="切换明细视图">
                                <button
                                    type="button"
                                    className={`view-switch-btn${viewMode === 'flow' ? ' active' : ''}`}
                                    onClick={() => setViewMode('flow')}
                                    aria-pressed={viewMode === 'flow'}
                                >
                                    <i className="ri-list-check" aria-hidden="true" />流水
                                </button>
                                <button
                                    type="button"
                                    className={`view-switch-btn${viewMode === 'statement' ? ' active' : ''}`}
                                    onClick={() => setViewMode('statement')}
                                    aria-pressed={viewMode === 'statement'}
                                >
                                    <i className="ri-file-list-3-line" aria-hidden="true" />对账单
                                </button>
                            </div>
                            <div className="search-field">
                                <i className="ri-search-line" aria-hidden="true" />
                                <input
                                    ref={searchInputRef}
                                    id="filter-key"
                                    className="form-control"
                                    placeholder="搜说明 / 分类 / 金额，按 / 聚焦"
                                    value={searchInput}
                                    onChange={handleSearchChange}
                                    onKeyDown={handleSearchKeyDown}
                                    aria-label="搜索流水"
                                />
                                {searchInput && (
                                    <button type="button" className="search-clear" onClick={handleClearSearch} title="清空搜索（Esc）">
                                        <i className="ri-close-line" />
                                    </button>
                                )}
                            </div>
                            <button
                                ref={copyBtnRef}
                                className="btn btn-outline btn-sm"
                                style={{ flexShrink: 0 }}
                                onClick={() => setCopyConfigOpen(v => !v)}
                                title="配置复制字段与选择范围"
                            >
                                <i className="ri-file-copy-line" style={{ marginRight: 4 }} />
                                复制
                            </button>
                            <button
                                type="button"
                                className={`btn btn-sm ${selectionMode ? 'btn-primary' : 'btn-outline'}`}
                                onClick={toggleSelectionMode}
                                aria-pressed={selectionMode}
                            >
                                <i className="ri-checkbox-multiple-line" style={{ marginRight: 4 }} />
                                {selectionMode ? '退出选择' : '选择'}
                            </button>
                        </div>
                    </div>

                    <div className="chip-row details-quick">
                        {quickViews.map(v => (
                            <button
                                key={v.key}
                                type="button"
                                className={`chip${v.active ? ' active' : ''}`}
                                onClick={v.apply}
                            >
                                {v.label}
                            </button>
                        ))}
                        {viewMode === 'flow' ? (
                            <>
                                <span className="chip-sep" />
                                <button
                                    type="button"
                                    className="chip chip-sort"
                                    onClick={cycleSort}
                                    title="切换排序：时间 / 金额"
                                >
                                    <i className="ri-sort-asc" aria-hidden="true" />
                                    {sortLabel}
                                </button>
                                {!amountSortDir && flowDayKeys.length > 1 && (
                                    <button type="button" className="chip chip-ghost" onClick={toggleCollapseAll}>
                                        {allDaysCollapsed ? '展开全部日期' : '收起全部日期'}
                                    </button>
                                )}
                            </>
                        ) : (
                            <span className="details-hint">
                                按时间正序 · 累计净额为筛选区间内净额，转账 / 平账不计入
                            </span>
                        )}
                    </div>

                    <div className="chip-row details-filterbar">
                        <span className="chip-row-label">筛选</span>
                        <FilterTrigger
                            label="日期"
                            filterType="date"
                            filterState={{ dateMonth: colFilters.dateMonth, dateDay: colFilters.dateDay }}
                            filterOptions={{ months: filterOptions.months }}
                            onApply={handleDateFilterApply}
                            isFiltered={hasDateFilter}
                        />
                        <FilterTrigger
                            label="类型"
                            filterType="multi"
                            filterState={{ value: colFilters.type }}
                            filterOptions={typeFilterOptions}
                            onApply={handleTypeFilterApply}
                            isFiltered={hasTypeFilter}
                        />
                        <FilterTrigger
                            label="一级"
                            filterType="multi"
                            filterState={{ value: colFilters.cat1 }}
                            filterOptions={filterOptions.cat1s}
                            onApply={handleCat1FilterApply}
                            isFiltered={hasCat1Filter}
                        />
                        <FilterTrigger
                            label="二级"
                            filterType="multi"
                            filterState={{ value: colFilters.cat2 }}
                            filterOptions={filterOptions.cat2s}
                            onApply={handleCat2FilterApply}
                            isFiltered={hasCat2Filter}
                        />
                        <FilterTrigger
                            label="说明"
                            filterType="text"
                            filterState={{ value: colFilters.desc }}
                            onApply={handleDescFilterApply}
                            isFiltered={hasDescFilter}
                        />
                        <FilterTrigger
                            label="金额"
                            filterType="amount"
                            filterState={{ amountMin: colFilters.amountMin, amountMax: colFilters.amountMax }}
                            onApply={handleAmountFilterApply}
                            isFiltered={hasAmountFilter}
                        />
                        {hasAnyFilter && (
                            <button type="button" className="chip chip-clear" onClick={clearAllFilters}>
                                清空全部
                            </button>
                        )}
                    </div>

                    {filterChips.length > 0 && (
                        <div className="chip-row details-filters">
                            <span className="chip-row-label">条件</span>
                            {filterChips.map(c => (
                                <span key={c.key} className="chip chip-filter">
                                    {c.label}
                                    <button type="button" className="chip-x" onClick={c.remove} title="移除此条件">
                                        <i className="ri-close-line" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

                    {copyConfigOpen && (
                        <CopyConfigPopover
                            anchorEl={copyBtnRef.current}
                            onClose={() => setCopyConfigOpen(false)}
                            selectedCols={selectedCols}
                            onToggleCol={handleToggleCol}
                            selectedCount={selectedCount}
                            totalCount={totalMatched}
                            onClearSelection={handleClearSelection}
                            onCopy={executeCopy}
                        />
                    )}
                </div>
                {/* 当前筛选结果摘要：明细页的“结论”，不是表格的附加装饰 */}
                <div className="stat-strip stat-strip--details">
                    <div className="stat-tile">
                        <div className="stat-label">记录</div>
                        <div className="stat-value">{totalMatched}</div>
                        <div className="stat-meta">
                            {summary.dayCount > 0 ? `覆盖 ${summary.dayCount} 天` : '无日期范围'}
                            {summary.other > 0 ? ` · 其他 ${summary.other} 笔` : ''}
                        </div>
                    </div>
                    <div className="stat-tile stat-tile--income">
                        <div className="stat-label">收入</div>
                        <div className="stat-value">{signed(summary.inc)}</div>
                        <div className="stat-meta">{summary.incCount} 笔入账</div>
                    </div>
                    <div className="stat-tile stat-tile--expense">
                        <div className="stat-label">支出</div>
                        <div className="stat-value">{signed(-summary.exp)}</div>
                        <div className="stat-meta">{summary.expCount} 笔支出</div>
                    </div>
                    <div className={`stat-tile stat-tile--balance${summary.bal < 0 ? ' negative' : ''}`}>
                        <div className="stat-label">结余</div>
                        <div className="stat-value">{signed(summary.bal)}</div>
                        <div className="stat-meta">
                            {summary.inc > 0 ? `储蓄率 ${Math.round((summary.bal / summary.inc) * 100)}%` : '暂无收入'}
                        </div>
                    </div>
                    <div className="stat-tile stat-tile--max">
                        <div className="stat-label">单笔最大</div>
                        <div className="stat-value">{summary.maxAmt ? signed(summary.maxAmt) : '0'}</div>
                        <div className="stat-meta" title={summary.maxDesc}>{summary.maxDesc || '—'}</div>
                    </div>
                </div>



                {totalMatched === 0 ? (
                    <div className="details-empty">
                        <div className="details-empty-title">
                            {hasAnyFilter ? '没有匹配的记录' : '还没有任何流水'}
                        </div>
                        {hasAnyFilter ? (
                            <button type="button" className="btn btn-outline btn-sm" onClick={clearAllFilters}>
                                清空筛选，查看全部
                            </button>
                        ) : (
                            <div className="details-empty-hint">点右下角的「记一笔」开始记录</div>
                        )}
                    </div>
                ) : viewMode === 'flow' ? (
                    <DetailsFlow
                        items={flowItems}
                        catById={catById}
                        collapsedDays={collapsedDays}
                        onToggleDay={handleToggleDay}
                        selectionMode={selectionMode}
                        selectedIds={selectedTxIds}
                        onToggleSelect={handleToggleRow}
                        onEdit={handleStartEdit}
                        resetKey={resetKey}
                    />
                ) : (
                    <DetailsStatement
                        months={statement.months}
                        catById={catById}
                        selectionMode={selectionMode}
                        selectedIds={selectedTxIds}
                        onToggleSelect={handleToggleRow}
                        onEdit={handleStartEdit}
                        resetKey={resetKey}
                    />
                )}

                {selectionMode && (
                    <div className="details-actionbar" role="region" aria-label="批量操作">
                        <div className="details-actionbar-info">
                            <span>已选 <b>{selectedCount}</b> 笔</span>
                            <span className="details-actionbar-total">收支合计 {fmtSignedMoney(selectedTotal)}</span>
                        </div>
                        <div className="details-actionbar-actions">
                            <button type="button" className="btn btn-outline btn-sm" onClick={handleSelectAllToggle}>
                                {selectedCount === totalMatched && totalMatched > 0 ? '取消全选' : '全选当前'}
                            </button>
                            <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={handleClearSelection}
                                disabled={selectedCount === 0}
                            >
                                清除选择
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => executeCopy(true)}
                                disabled={selectedCount === 0}
                            >
                                <i className="ri-file-copy-line" style={{ marginRight: 4 }} />
                                复制选中
                            </button>
                        </div>
                    </div>
                )}

            </div>

            <TxEditDialog
                tx={editingTx}
                formData={editFormData}
                onChange={handleEditChange}
                onSave={handleSaveEdit}
                onClose={handleCloseEdit}
                onDelete={() => handleDelete(editingTx)}
                cats={data.cats}
                saving={saving}
            />
        </div>
    );
});

export default Details;
