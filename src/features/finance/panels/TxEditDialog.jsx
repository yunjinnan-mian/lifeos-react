// ============================================================
// Finance Pro — TxEditDialog 单笔编辑（原生 <dialog>）
// ------------------------------------------------------------
// 之前编辑是“把整行变成输入框”，日期输入还会被列宽裁掉。
// 这里改用原生 <dialog>：焦点陷阱、Esc 关闭、背景 inert 都由浏览器
// 负责；行本身只负责展示，不再为编辑牺牲列宽。
// 类型由所选分类推导，保存时会同步修正两个账户桶的余额。
// ============================================================

import { useEffect, useMemo, useRef } from 'react';
import { getCatMap } from '../utils/catMap';
import { TYPE_LABELS, typeLabelOf } from '../utils/detailsView';

const PSEUDO_CATS = [
    { value: '平账支出', label: '🔧 平账支出' },
    { value: '平账收入', label: '🔧 平账收入' },
];

function buildGroups(cats) {
    const map = new Map();
    [...(cats || [])]
        .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0))
        .forEach(c => {
            if (!c?.id) return;
            const key = `${c.type}|${c.group || '其他'}`;
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    label: `${TYPE_LABELS[c.type] || c.type} · ${c.group || '其他'}`,
                    options: [],
                });
            }
            map.get(key).options.push({ value: c.id, label: `${c.icon || ''} ${c.name || c.id}`.trim() });
        });
    return [...map.values()];
}

export default function TxEditDialog({ tx, formData, onChange, onSave, onClose, onDelete, cats, saving }) {
    const dialogRef = useRef(null);
    const descRef = useRef(null);

    const groups = useMemo(() => buildGroups(cats), [cats]);
    const selectedCat = useMemo(
        () => (cats || []).find(c => c.id === formData.cat2),
        [cats, formData.cat2]
    );
    const isPseudoAdjust = formData.cat2 === '平账收入' || formData.cat2 === '平账支出';
    const isUnchangedTransfer = tx?.type === 'transfer' && formData.cat2 === tx?.cat2;
    const type = isUnchangedTransfer
        ? 'transfer'
        : (selectedCat?.type || (isPseudoAdjust ? 'adjust' : tx?.type) || 'expense');
    const cat1 = selectedCat?.group || (isPseudoAdjust ? '其他' : getCatMap(cats)[formData.cat2] || '其他');
    const accountLabel = type === 'income' ? '收入账户' : type === 'expense' ? '支出账户' : '账户';

    // 打开/关闭交给 showModal/close：Esc、焦点陷阱、背景 inert 都是原生的
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (tx && !dialog.open) {
            dialog.showModal();
            requestAnimationFrame(() => descRef.current?.focus());
        }
        if (!tx && dialog.open) dialog.close();
    }, [tx]);

    useEffect(() => () => {
        const dialog = dialogRef.current;
        if (dialog?.open) dialog.close();
    }, []);

    if (!tx) return null;

    const dateValue = String(formData.date || '').replace(' ', 'T').slice(0, 16);

    return (
        <dialog
            ref={dialogRef}
            className="tx-dialog"
            aria-labelledby="tx-dialog-title"
            onClose={onClose}
            onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
        >
            <form
                className="tx-dialog-card"
                onSubmit={e => { e.preventDefault(); onSave(); }}
            >
                <div className="tx-dialog-head">
                    <div>
                        <h2 id="tx-dialog-title" className="tx-dialog-title">编辑流水</h2>
                        <div className="tx-dialog-sub">
                            {typeLabelOf({ type })} · {cat1} · 记入{accountLabel}
                        </div>
                    </div>
                    <button type="button" className="tx-icon-btn" onClick={onClose} aria-label="关闭">
                        <i className="ri-close-line" />
                    </button>
                </div>

                <div className="tx-form-grid">
                    <label className="tx-field">
                        <span className="tx-label">日期时间</span>
                        <input
                            type="datetime-local"
                            className="form-control"
                            value={dateValue}
                            onChange={e => onChange({ date: e.target.value })}
                        />
                    </label>

                    <label className="tx-field">
                        <span className="tx-label">金额</span>
                        <input
                            type="number"
                            step="0.01"
                            inputMode="decimal"
                            className="form-control tx-amount-input"
                            value={formData.amount ?? ''}
                            onChange={e => onChange({ amount: e.target.value })}
                        />
                    </label>

                    <label className="tx-field tx-field--wide">
                        <span className="tx-label">分类</span>
                        <select
                            className="form-control"
                            value={formData.cat2 || ''}
                            onChange={e => onChange({ cat2: e.target.value })}
                        >
                            <option value="">(选择分类)</option>
                            {groups.map(group => (
                                <optgroup key={group.key} label={group.label}>
                                    {group.options.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </optgroup>
                            ))}
                            <optgroup label="手工调账">
                                {PSEUDO_CATS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </optgroup>
                        </select>
                    </label>

                    <label className="tx-field tx-field--wide">
                        <span className="tx-label">说明</span>
                        <input
                            ref={descRef}
                            type="text"
                            className="form-control"
                            value={formData.desc || ''}
                            onChange={e => onChange({ desc: e.target.value })}
                            placeholder="这笔钱花在哪 / 从哪来"
                        />
                    </label>
                </div>

                <div className="tx-dialog-foot">
                    <button type="button" className="btn btn-danger-ghost" onClick={onDelete}>
                        <i className="ri-delete-bin-line" style={{ marginRight: 4 }} />
                        删除
                    </button>
                    <span className="tx-foot-grow" />
                    <button type="button" className="btn btn-outline" onClick={onClose}>取消</button>
                    <button type="submit" className="btn btn-primary" disabled={saving || !formData.cat2}>
                        {saving ? '保存中…' : '保存'}
                    </button>
                </div>
            </form>
        </dialog>
    );
}

