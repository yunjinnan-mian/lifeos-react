// ============================================================
// Finance Pro — ExportModal 年终封存
// 生成「整个工具 + 该年数据」的单文件只读 HTML。
// 模板由 scripts/build-archive-template.mjs 在构建时生成。
// ============================================================

import { useMemo, useState } from 'react';
import { useFinance } from '../index';
import { db } from '../../../lib/firebase';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { FinanceDB } from '../../../lib/db';

const DATA_MARKER = '/*__FINANCE_ARCHIVE_DATA__*/null';
const TEMPLATE_FILE = 'finance-archive-template.html';

async function loadSidecarData(yearStr) {
    const [accRes, snapsRes, budgetRes] = await Promise.allSettled([
        getDoc(doc(db, 'config', 'assets_accounts')),
        getDocs(collection(db, 'assets_snapshots')),
        FinanceDB.getFifoBudgets(Number(yearStr)),
    ]);
    const accounts = accRes.status === 'fulfilled' && accRes.value.exists()
        ? (accRes.value.data().accounts ?? []) : [];
    const snapshots = snapsRes.status === 'fulfilled'
        ? snapsRes.value.docs.map(d => d.data()).filter(s => String(s.date || '').startsWith(yearStr))
        : [];
    const budgets = budgetRes.status === 'fulfilled' ? (budgetRes.value || {}) : {};
    return {
        assets: { accounts, snapshots },
        fifo: { year: Number(yearStr), budgets },
    };
}

function buildPayload(data, yearStr, sidecar) {
    const yearTxs = (data.txs || []).filter(t => String(t.date || '').startsWith(yearStr));
    const yearHistory = (data.history || []).filter(h => String(h.month || '').startsWith(yearStr));
    const yearMemos = (data.memoBlocks || []).filter(
        b => String(b.date || '').replace(/\./g, '-').startsWith(yearStr)
    );
    return {
        kind: 'finance-archive',
        schemaVersion: 1,
        year: yearStr,
        exportedAt: new Date().toISOString(),
        counts: { transactions: yearTxs.length },
        data: { ...data, txs: yearTxs, history: yearHistory, memoBlocks: yearMemos },
        assets: sidecar.assets,
        fifo: sidecar.fifo,
    };
}

export default function ExportModal({ open, onClose }) {
    const { data, showToast } = useFinance();
    const [busyYear, setBusyYear] = useState(null);

    const years = useMemo(() => {
        const s = new Set();
        (data.txs || []).forEach(t => { if (t.date) s.add(String(t.date).slice(0, 4)); });
        s.add(String(new Date().getFullYear()));
        return [...s].filter(Boolean).sort((a, b) => b.localeCompare(a));
    }, [data.txs]);

    if (!open) return null;

    const handleExport = async (year) => {
        if (busyYear) return;
        const yearStr = String(year);
        const ok = window.confirm(
            `确定生成 ${yearStr} 年封存文件？\n\n` +
            '将把整个 Finance 工具（界面 + 该年数据）打包成一个独立的只读 HTML。\n' +
            '文件可离线双击打开，不会影响线上数据。'
        );
        if (!ok) return;

        setBusyYear(yearStr);
        try {
            const sidecar = await loadSidecarData(yearStr);
            const payload = buildPayload(data, yearStr, sidecar);

            const templateUrl = `${import.meta.env.BASE_URL || '/'}${TEMPLATE_FILE}`;
            const res = await fetch(templateUrl, { cache: 'no-store' });
            if (!res.ok) throw new Error(`缺少封存模板（${res.status}）`);
            let html = await res.text();
            if (!html.includes(DATA_MARKER)) throw new Error('封存模板格式不正确，请重新生成模板');

            // 用函数替换：避免 JSON 里的 $& / $' 被当成替换指令
            const json = JSON.stringify(payload)
                .replace(/</g, '\\u003c')
                .replace(/\u2028/g, '\\u2028')
                .replace(/\u2029/g, '\\u2029');
            html = html.replace(DATA_MARKER, () => json);
            html = html.replace(
                /<title>[\s\S]*?<\/title>/,
                () => `<title>Finance 封存 · ${yearStr}</title>`
            );

            const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `Finance_封存_${yearStr}_${new Date().toISOString().slice(0, 10)}.html`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(a.href);

            showToast(`📦 ${yearStr} 年封存已生成（${(blob.size / 1048576).toFixed(1)} MB，${payload.counts.transactions} 笔）`);
            onClose();
        } catch (e) {
            console.error('封存失败', e);
            showToast(`封存失败：${e.message}`, 'error');
        } finally {
            setBusyYear(null);
        }
    };


    return (
        <div className="modal-overlay open" onClick={e => e.target === e.currentTarget && !busyYear && onClose()}>
            <div className="modal" style={{ width: 420 }}>
                <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: 12 }}>📦 年终封存</h3>
                <p style={{ fontSize: 13, color: '#718096', marginBottom: 12 }}>
                    选择年份后，会生成一个包含<strong>完整 Finance 工具 + 该年数据</strong>的独立 HTML（只读）。
                    打开后可直接用总览、明细、FIFO 等页面翻查，不需要服务器。
                </p>
                <p style={{ fontSize: 12, color: '#A0AEC0', marginBottom: 16 }}>
                    文件约 4–6 MB，首次打开需要几秒加载脚本；封存副本不提供记账/导入/清空等写入功能。
                </p>

                <div style={{ display: 'grid', gap: 6, marginBottom: 20 }}>
                    {years.map(y => {
                        const yTxs = (data.txs || []).filter(t => String(t.date || '').startsWith(y));
                        const has = yTxs.length > 0;
                        const busy = busyYear === y;
                        return (
                            <div key={y} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', border: '1px solid #EDF2F7', borderRadius: 10, background: has ? '#fff' : '#F8FAFC' }}>
                                <div>
                                    <span style={{ fontWeight: 700, fontSize: 15 }}>{y} 年</span>
                                    <span style={{ fontSize: 12, color: '#A0AEC0', marginLeft: 8 }}>{yTxs.length} 笔</span>
                                </div>
                                <button
                                    className="btn btn-primary"
                                    style={{ padding: '6px 14px', fontSize: 12 }}
                                    disabled={Boolean(busyYear)}
                                    onClick={() => handleExport(y)}
                                >
                                    {busy ? '生成中…' : busyYear ? '请稍候' : '生成封存'}
                                </button>
                            </div>
                        );
                    })}
                </div>

                <div style={{ textAlign: 'right' }}>
                    <button className="btn btn-outline" disabled={Boolean(busyYear)} onClick={onClose}>取消</button>
                </div>
            </div>
        </div>
    );
}
