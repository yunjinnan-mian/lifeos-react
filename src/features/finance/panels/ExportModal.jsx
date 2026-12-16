// ============================================================
// Finance Pro — ExportModal 年终封存
// 一次性读取云端全部年份，生成「整个工具 + 全部数据」的单文件只读 HTML。
// 模板由 scripts/build-archive-template.mjs 在构建时生成。
// ============================================================

import { useState } from 'react';
import { useFinance } from '../index';
import { db } from '../../../lib/firebase';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { FinanceDB } from '../../../lib/db';

const DATA_MARKER = '/*__FINANCE_ARCHIVE_DATA__*/null';
const TEMPLATE_FILE = 'finance-archive-template.html';

function txYear(tx) {
    const m = String(tx?.date || '').match(/^(\d{4})/);
    return m ? m[1] : '';
}

async function fetchAllTransactions() {
    const snap = await getDocs(collection(db, 'transactions'));
    const list = [];
    snap.forEach(d => {
        const raw = d.data();
        list.push(raw.id ? raw : { ...raw, id: d.id });
    });
    return list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

async function loadAllSidecar(yearList) {
    const [accRes, snapsRes] = await Promise.allSettled([
        getDoc(doc(db, 'config', 'assets_accounts')),
        getDocs(collection(db, 'assets_snapshots')),
    ]);

    const accounts = accRes.status === 'fulfilled' && accRes.value.exists()
        ? (accRes.value.data().accounts ?? []) : [];
    const snapshots = snapsRes.status === 'fulfilled'
        ? snapsRes.value.docs.map(d => d.data()) : [];

    const pairs = await Promise.allSettled(
        yearList.map(y => FinanceDB.getFifoBudgets(Number(y)))
    );
    const budgetsByYear = {};
    yearList.forEach((y, i) => {
        const res = pairs[i];
        budgetsByYear[y] = res.status === 'fulfilled' ? (res.value || {}) : {};
    });

    return {
        assets: { accounts, snapshots },
        fifo: { budgetsByYear },
    };
}

function buildFullPayload(data, txs, sidecar) {
    const years = [...new Set(txs.map(txYear).filter(Boolean))].sort();
    const byYear = {};
    txs.forEach(t => {
        const y = txYear(t);
        if (!y) return;
        byYear[y] = (byYear[y] || 0) + 1;
    });
    const label = years.length === 0
        ? '全部'
        : years.length === 1 ? years[0] : `${years[0]}–${years[years.length - 1]}`;

    return {
        kind: 'finance-archive',
        schemaVersion: 2,
        year: label,
        years,
        exportedAt: new Date().toISOString(),
        counts: { transactions: txs.length, byYear },
        data: { ...data, txs },
        assets: sidecar.assets,
        fifo: sidecar.fifo,
    };
}

export default function ExportModal({ open, onClose }) {
    const { data, showToast, availableYears } = useFinance();
    const [busy, setBusy] = useState(false);

    if (!open) return null;

    const yearsPreview = (availableYears || []).slice().sort().join(' / ') || '按云端实际数据';

    const handleExport = async () => {
        if (busy) return;
        const ok = window.confirm(
            '确定生成完整封存文件？\n\n' +
            '会一次性读取云端全部年份的交易、资产快照和 FIFO 预算，\n' +
            '打包成一个独立的只读 HTML。生成后可以再清空/删除云端数据。\n' +
            '文件可离线双击打开，不会修改线上数据。'
        );
        if (!ok) return;

        setBusy(true);
        try {
            showToast('📦 正在读取云端全部数据…');
            const txs = await fetchAllTransactions();
            const years = [...new Set(txs.map(txYear).filter(Boolean))].sort();
            const sidecar = await loadAllSidecar(years);
            const payload = buildFullPayload(data, txs, sidecar);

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
                () => `<title>Finance 封存 · ${payload.year}</title>`
            );

            const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `Finance_封存_完整_${new Date().toISOString().slice(0, 10)}.html`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(a.href);

            showToast(`📦 完整封存已生成（${(blob.size / 1048576).toFixed(1)} MB，${payload.counts.transactions} 笔）`);
            onClose();
        } catch (e) {
            console.error('封存失败', e);
            showToast(`封存失败：${e.message}`, 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-overlay open" onClick={e => e.target === e.currentTarget && !busy && onClose()}>
            <div className="modal" style={{ width: 440 }}>
                <h3 style={{ marginTop: 0, borderBottom: '1px solid #eee', paddingBottom: 12 }}>📦 年终封存</h3>
                <p style={{ fontSize: 13, color: '#718096', marginBottom: 12 }}>
                    一次性读取<strong>云端全部年份</strong>，把完整 Finance 工具 + 所有数据打包成一个只读 HTML。
                    不再按年份分开存；打开后可以在年份胶囊 / FIFO 年份下拉里切换查看。
                </p>
                <p style={{ fontSize: 12, color: '#A0AEC0', marginBottom: 12 }}>
                    年份索引：{yearsPreview}。生成时会重新读取云端全量交易、资产快照和 FIFO 预算。
                </p>
                <p style={{ fontSize: 12, color: '#A0AEC0', marginBottom: 18 }}>
                    文件大小随年份增长（当前约 3–6 MB，每年约 +0.5 MB）；封存副本只读，不提供记账/导入/清空。
                </p>

                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 16px', border: '1px solid #EDF2F7', borderRadius: 10, background: '#fff',
                    marginBottom: 20,
                }}>
                    <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>全部年份</div>
                        <div style={{ fontSize: 12, color: '#A0AEC0' }}>含总览 / 明细 / FIFO / 资产快照 / 备忘录</div>
                    </div>
                    <button
                        className="btn btn-primary"
                        style={{ padding: '7px 16px', fontSize: 13 }}
                        disabled={busy}
                        onClick={handleExport}
                    >
                        {busy ? '读取并生成中…' : '生成完整封存'}
                    </button>
                </div>

                <div style={{ textAlign: 'right' }}>
                    <button className="btn btn-outline" disabled={busy} onClick={onClose}>取消</button>
                </div>
            </div>
        </div>
    );
}
