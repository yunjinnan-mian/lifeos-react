// ============================================================
// Finance Pro — QuickPanel 快速记账
// ------------------------------------------------------------
// 布局：桌面在 FAB 上方弹出 384px 悬浮卡（不遮挡页面）；
//       ≤768px 改为底部抽屉 + 遮罩。
// 视觉：与账本主题一致（浅色卡 + 墨色字 + 主色点缀）。
// 表单：金额 / 日期（今天·昨天·前天 + 自定义）/ 账户 / 分类 / 备注。
// 可靠性：交易与账户余额放进同一个 writeBatch 原子写入；
//         失败时面板与输入保持不变，直接重试即可。
// 交互：Esc / × / 点外部关闭；提交后保留选择，方便连续记账。
// ============================================================

import { useState, useCallback, useRef, useEffect, memo } from 'react';
import { useFinance } from '../index';
import { getCatMap } from '../utils/catMap';
import { getTypeAccount } from '../utils/accounts';
import { readableTextColor } from '../utils/color';

const PREFS_KEY = 'finance_quick_prefs';
const DATE_CHIPS = [
    { label: '今天', offset: 0 },
    { label: '昨天', offset: -1 },
    { label: '前天', offset: -2 },
];

function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { return {}; }
}
function savePrefs(next) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* 隐私模式下忽略 */ }
}

const pad2 = (n) => String(n).padStart(2, '0');
function dateKeyOf(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function todayKey() { return dateKeyOf(new Date()); }
function shiftDateKey(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return dateKeyOf(d);
}
function nowTime() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// 浮动伤害数字：即时的"记一笔"反馈（保留原动效）
function spawnFloatingDmg(amt, type, anchorEl) {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'floating-dmg';
    el.textContent = (type === 'income' ? '+' : '-') + '¥' + amt.toLocaleString('zh-CN');
    el.style.color = type === 'income' ? '#4CAF7D' : '#E05A3A';
    el.style.left = (rect.left + rect.width / 2 - 40) + 'px';
    el.style.top = (rect.top - 10) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
}

function QuickPanel() {
    const { data, addTxWithAccount, showToast } = useFinance();
    const prefsRef = useRef(loadPrefs());

    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState(() => (prefsRef.current.mode === 'inc' ? 'inc' : 'exp'));
    const [selCat, setSelCat] = useState('');
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [dateStr, setDateStr] = useState(todayKey);
    const [submitting, setSubmitting] = useState(false);
    const [count, setCount] = useState(0);   // 本次打开已记笔数

    const panelRef = useRef(null);
    const fabRef = useRef(null);
    const amtRef = useRef(null);
    const submitRef = useRef(null);

    // 不区分账户：支出自动记到「支出账户」，收入自动记到「收入账户」
    const targetAccount = getTypeAccount(data.acc, mode === 'inc' ? 'income' : 'expense');

    // 只记住收支模式，下次打开直接沿用；日期每次打开重置为今天
    useEffect(() => {
        savePrefs({ mode });
    }, [mode]);

    const close = useCallback(() => setOpen(false), []);

    const openPanel = useCallback(() => {
        setSelCat('');
        setAmount('');
        setNote('');
        setDateStr(todayKey());
        setCount(0);
        setOpen(true);
        // 等入场动画开始后再聚焦，避免移动端键盘把动画顶掉
        setTimeout(() => amtRef.current?.focus(), 80);
    }, []);

    const toggleOpen = useCallback(() => {
        if (open) close(); else openPanel();
    }, [open, close, openPanel]);

    // Esc 关闭：捕获阶段拦下，避免触发全局"折叠侧栏"；点外部也关闭
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
        };
        const onDown = (e) => {
            if (panelRef.current?.contains(e.target)) return;
            if (fabRef.current?.contains(e.target)) return;
            close();
        };
        window.addEventListener('keydown', onKey, true);
        document.addEventListener('mousedown', onDown);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('mousedown', onDown);
        };
    }, [open, close]);

    const expCats = data.cats.filter(c => c.type === 'expense').sort((a, b) => a.sort - b.sort);
    const incCats = data.cats.filter(c => c.type === 'income').sort((a, b) => a.sort - b.sort);
    const cats = mode === 'exp' ? expCats : incCats;

    const amt = parseFloat(amount) || 0;
    const selectedCat = data.cats.find(c => c.id === selCat);
    const canSubmit = Boolean(selectedCat) && amt > 0;
    const dateIsToday = dateStr === todayKey();

    const handleSubmit = useCallback(async () => {
        if (!canSubmit || submitting) return;
        const account = getTypeAccount(data.acc, mode === 'inc' ? 'income' : 'expense');
        if (!account) { showToast('还没有可用账户', 'error'); return; }

        const type = mode === 'inc' ? 'income' : 'expense';
        const cat1 = getCatMap(data.cats)[selCat] || '其他';
        const desc = note.trim() || selectedCat?.name || selCat;
        const date = `${dateStr} ${nowTime()}`;

        setSubmitting(true);
        try {
            await addTxWithAccount(
                { date, amount: amt, type, cat2: selCat, cat1, desc, accId: account.id },
                account.id,
                type === 'income' ? amt : -amt
            );
            spawnFloatingDmg(amt, type, submitRef.current || fabRef.current);
            showToast(`${type === 'income' ? '💰' : '⚔️'} ${desc} ¥${amt.toLocaleString('zh-CN')} 已记录`);
            // 连续记账：保留金额以外的选择，只清空金额与备注
            setAmount('');
            setNote('');
            setCount(c => c + 1);
            requestAnimationFrame(() => amtRef.current?.focus());
        } catch {
            // addTxWithAccount 内部已提示失败；这里保持面板与输入不变，可立即重试
        } finally {
            setSubmitting(false);
        }
    }, [canSubmit, submitting, data.acc, data.cats, mode, selCat, note, selectedCat, dateStr, amt, addTxWithAccount, showToast]);

    const handleEnter = useCallback((e) => {
        if (e.key === 'Enter') { e.preventDefault(); handleSubmit(); }
    }, [handleSubmit]);

    return (
        <>
            {/* 移动端遮罩：桌面不显示，不打断页面其余操作 */}
            {open && <div className="quick-backdrop" onClick={close} />}

            <button
                ref={fabRef}
                type="button"
                className={`quick-fab${open ? ' open' : ''}`}
                onClick={toggleOpen}
                title={open ? '关闭快速记账（Esc）' : '快速记账'}
                aria-label={open ? '关闭快速记账' : '快速记账'}
            >
                <i className={open ? 'ri-close-line' : 'ri-add-line'} />
            </button>

            {open && (
                <div ref={panelRef} className="quick-card" role="dialog" aria-label="快速记账">
                    {/* 标题栏 */}
                    <div className="qp-head">
                        <div className="qp-title">快速记账</div>
                        <div className="qp-head-right">
                            {count > 0 && <span className="qp-count">本次已记 {count} 笔</span>}
                            <button type="button" className="qp-close" onClick={close} title="关闭（Esc）">
                                <i className="ri-close-line" />
                            </button>
                        </div>
                    </div>

                    <div className="quick-body">
                        {/* 收支模式 */}
                        <div className="qp-mode-bar">
                            <button
                                type="button"
                                className={`qp-mode-btn${mode === 'exp' ? ' active-exp' : ''}`}
                                onClick={() => { setMode('exp'); setSelCat(''); }}
                            >支出</button>
                            <button
                                type="button"
                                className={`qp-mode-btn${mode === 'inc' ? ' active-inc' : ''}`}
                                onClick={() => { setMode('inc'); setSelCat(''); }}
                            >收入</button>
                        </div>

                        {/* 金额 */}
                        <div className={`qp-amount${mode === 'inc' ? ' inc' : ''}`}>
                            <span className="qp-currency">¥</span>
                            <input
                                ref={amtRef}
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={amount}
                                onChange={e => setAmount(e.target.value)}
                                onKeyDown={handleEnter}
                                aria-label="金额"
                            />
                        </div>

                        {/* 日期：今天 / 昨天 / 前天 + 自定义 */}
                        <div className="qp-meta">
                            <span className="qp-meta-label">日期</span>
                            {DATE_CHIPS.map(chip => {
                                const key = shiftDateKey(chip.offset);
                                return (
                                    <button
                                        key={chip.offset}
                                        type="button"
                                        className={`qp-chip${dateStr === key ? ' active' : ''}`}
                                        onClick={() => setDateStr(key)}
                                    >{chip.label}</button>
                                );
                            })}
                            <input
                                type="date"
                                className="qp-date-input"
                                value={dateStr}
                                max={todayKey()}
                                onChange={e => e.target.value && setDateStr(e.target.value)}
                                aria-label="选择日期"
                            />
                        </div>

                        {/* 账户：按收支类型自动落桶，不可选 */}
                        <div className="qp-meta">
                            <span className="qp-meta-label">账户</span>
                            <span className="qp-account-name">{targetAccount?.name || '未设置账户'}</span>
                            <span className="qp-account-hint">自动</span>
                        </div>

                        {/* 分类 */}
                        <div className="qp-cats">
                            {cats.map(c => (
                                <button
                                    key={c.id}
                                    type="button"
                                    className={`qp-cat-btn${selCat === c.id ? ' selected' : ''}`}
                                    style={{ '--cat-color': readableTextColor(c.color, '#FFF9EE', 4.5) }}
                                    onClick={() => setSelCat(c.id)}
                                    title={c.name}
                                >
                                    <span className="qp-cat-icon">{c.icon}</span>
                                    <span className="qp-cat-name">{c.name}</span>
                                </button>
                            ))}
                        </div>

                        {/* 备注 */}
                        <input
                            type="text"
                            className="qp-note"
                            placeholder="备注（可选）"
                            maxLength={50}
                            value={note}
                            onChange={e => setNote(e.target.value)}
                            onKeyDown={handleEnter}
                            aria-label="备注"
                        />

                        {/* 摘要 + 提交 */}
                        <div className="qp-footer">
                            <span className="qp-summary">
                                {canSubmit
                                    ? `${mode === 'inc' ? '收入' : '支出'} · ${dateIsToday ? '今天' : dateStr.slice(5)} · ${selectedCat?.name}`
                                    : (selCat ? '输入金额后提交' : '选择分类后提交')}
                            </span>
                            <button
                                ref={submitRef}
                                type="button"
                                className={`qp-submit ${mode === 'inc' ? 'inc' : 'exp'}`}
                                disabled={!canSubmit || submitting}
                                onClick={handleSubmit}
                            >
                                {submitting ? '记录中…' : '记一笔'}
                            </button>
                        </div>
                        <div className="qp-hint">Esc 关闭 · Enter 提交 · 可连续记账</div>
                    </div>
                </div>
            )}
        </>
    );


}

export default memo(QuickPanel);
