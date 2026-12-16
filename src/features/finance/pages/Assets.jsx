// ============================================================
// Finance Pro — Assets 资产快照 (Timeline 极简版)
// 时间线折叠 · 内联发光录入 · 纯粹资产变动
// ============================================================

import { useState, useEffect, useMemo, memo } from 'react';
import { db } from '../../../lib/firebase';
import { doc, getDoc, setDoc, collection, getDocs, deleteDoc } from 'firebase/firestore';
import { useFinance } from '../index';
import { getFinanceArchive } from '../archive/archiveMode';

// ── Firebase 数据层 ───────────────────────────────────────
const ACCOUNTS_REF  = doc(db, 'config', 'assets_accounts');
const SNAPSHOTS_COL = 'assets_snapshots';

async function fetchAccounts() {
    const archive = getFinanceArchive();
    if (archive) return archive.assets?.accounts ?? [];
    const snap = await getDoc(ACCOUNTS_REF);
    return snap.exists() ? (snap.data().accounts ?? []) :[];
}
async function persistAccounts(accounts) {
    if (getFinanceArchive()) return;
    await setDoc(ACCOUNTS_REF, { accounts, updatedAt: new Date().toISOString() });
}
async function fetchSnapshots() {
    const archive = getFinanceArchive();
    if (archive) return [...(archive.assets?.snapshots ?? [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const snap = await getDocs(collection(db, SNAPSHOTS_COL));
    const list =[];
    snap.forEach(d => list.push(d.data()));
    return list.sort((a, b) => a.date.localeCompare(b.date));
}
async function persistSnapshot(snapshot) {
    if (getFinanceArchive()) return;
    await setDoc(doc(db, SNAPSHOTS_COL, snapshot.id), { ...snapshot, updatedAt: new Date().toISOString() });
}
async function removeSnapshot(id) {
    if (getFinanceArchive()) return;
    await deleteDoc(doc(db, SNAPSHOTS_COL, id));
}

// ── 格式化工具 ────────────────────────────────────────────────
const fmt = (n) => n == null ? '—' : Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDiff = (n) => n == null ? '—' : (n >= 0 ? '+' : '') + fmt(n);
function fmtDate(d) {
    if (!d) return '';
    const clean = d.replace('T', ' ');
    const [datePart, timePart] = clean.split(' ');
    const [, m, day] = datePart.split('-');
    let res = `${parseInt(m)}月${parseInt(day)}日`;
    if (timePart) {
        const [hh, min] = timePart.split(':');
        res += ` ${hh}:${min}`;
    }
    return res;
}
function getTodayDateTime() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
}

// ════════════════════════════════════════════════════════════
const Assets = memo(function Assets() {
    const { showToast, data, archiveMode, loadYears } = useFinance();

    const [accounts,  setAccounts]  = useState([]);
    const [snapshots, setSnapshots] = useState([]);
    const [loaded,    setLoaded]    = useState(false);

    // 交互状态
    const [expandedId, setExpandedId] = useState(null); // 当前展开的快照卡片
    const [hoverChartIdx, setHoverChartIdx] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [editingSnapshotId, setEditingSnapshotId] = useState(null);
    const [formDate, setFormDate] = useState('');
    const [formBalances, setFormBalances] = useState({});

    // 账户管理状态
    const [isManagingAcc, setIsManagingAcc] = useState(false);
    const [newAccName, setNewAccName] = useState('');

    // ── 初始加载 ──────────────────────────────────────────
    useEffect(() => {
        Promise.all([fetchAccounts(), fetchSnapshots()])
            .then(([accs, snaps]) => { setAccounts(accs); setSnapshots(snaps); setLoaded(true); })
            .catch(() => setLoaded(true));
    },[]);

    // ── 派生数据计算 (倒序排列，最新在最上) ────────────────
    const txs = useMemo(() => data?.txs || [], [data]);

    // 资产快照会跨年对比；懒加载模式下把快照涉及到的年份补进来，
    // 否则“账单统计 / 平账误差”会只用当前年数据算，数字不准。
    useEffect(() => {
        if (archiveMode || snapshots.length === 0) return;
        const years = [...new Set(
            snapshots.map(s => String(s.date || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y))
        )];
        if (years.length > 0) loadYears?.(years);
    }, [snapshots, archiveMode, loadYears]);

    const rows = useMemo(() => {
        // 辅助函数：标准化日期时间为 YYYY-MM-DD HH:mm:ss
        const normalizeDateTimeStr = (dStr) => {
            if (!dStr) return '';
            let cleanStr = dStr.replace('T', ' ').trim();
            let [datePart, timePart] = cleanStr.split(' ');

            const dParts = datePart.split('-');
            const yyyy = dParts[0];
            const mm = dParts[1]?.padStart(2, '0') || '00';
            const dd = dParts[2]?.padStart(2, '0') || '00';

            // 如果是旧快照或只有日期的记录，默认设为当天的最后一秒，以囊括全天账单
            if (!timePart) timePart = '23:59:59';
            const tParts = timePart.split(':');
            const hh = tParts[0]?.padStart(2, '0') || '00';
            const min = tParts[1]?.padStart(2, '0') || '00';
            const ss = tParts[2]?.padStart(2, '0') || '00';

            return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
        };

        const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
        return sorted.map((snap, idx) => {
            const total = accounts.reduce((s, a) => s + (snap.balances?.[a.id] ?? 0), 0);
            let actualDiff = null;
            let recordedDiff = null; 
            let untrackedDiff = null; 
            
            if (idx > 0) {
                const prev = sorted[idx - 1];
                const prevTotal = accounts.reduce((s, a) => s + (prev.balances?.[a.id] ?? 0), 0);
                actualDiff = total - prevTotal;

                if (txs && txs.length > 0) {
                    const normPrevDate = normalizeDateTimeStr(prev.date);
                    const normSnapDate = normalizeDateTimeStr(snap.date);

                    // 1. 严格使用补零后的纯日期进行区间对比
                    const periodTxs = txs.filter(r => {
                        if (!r.date) return false;
                        const normRecordDate = normalizeDateTimeStr(r.date);
                        return normRecordDate > normPrevDate && normRecordDate <= normSnapDate;
                    });
                    
                    // 2. 严格按类型计算，排除 transfer 和 adjust 的干扰
                    recordedDiff = periodTxs.reduce((sum, r) => {
                        let amount = Number(r.amount || 0);
                        if (r.type === 'expense') {
                            return sum - amount;
                        } else if (r.type === 'income') {
                            return sum + amount;
                        }
                        // 其他所有类型 (transfer, adjust, undefined) 均不计入"真实账单变动"
                        return sum;
                    }, 0);

                    untrackedDiff = actualDiff - recordedDiff;
                }
            }
            return { ...snap, total, actualDiff, recordedDiff, untrackedDiff };
        }).reverse();
    }, [snapshots, accounts, txs]); // 确保依赖项包含 txs

    const latestTotal = rows.length > 0 ? rows[0].total : 0;

    // ── 原生 SVG 平滑曲线图 & 引力线 ──────────────────────────────
    const chartRender = useMemo(() => {
        if (rows.length < 2) return null;
        const forwardRows = [...rows].reverse(); // 绘图需要正序(从左到右)
        
        const chartWidth = 1000;
        const chartHeight = 100;
        const totals = forwardRows.map(r => r.total);
        const minTotal = Math.min(...totals);
        const maxTotal = Math.max(...totals);
        
        // ✨ 计算引力线 (下一个 5万 的整数关口)
        const gravityTarget = Math.ceil(maxTotal / 50000) * 50000;
        const pad = (gravityTarget - minTotal) * 0.1 || maxTotal * 0.1;
        const yMin = minTotal - pad;
        const yMax = Math.max(maxTotal + pad, gravityTarget + pad * 0.5);
        const yRange = yMax - yMin;

        const pts = forwardRows.map((r, i) => ({
            x: (i / (forwardRows.length - 1)) * chartWidth,
            y: chartHeight - ((r.total - yMin) / yRange) * chartHeight,
        }));
        
        const gravityY = chartHeight - ((gravityTarget - yMin) / yRange) * chartHeight;

        let curvePath = '';
        if (pts.length === 2) {
            curvePath = `M ${pts[0].x},${pts[0].y} L ${pts[1].x},${pts[1].y}`;
        } else {
            curvePath = `M ${pts[0].x},${pts[0].y}`;
            for (let i = 0; i < pts.length - 1; i++) {
                const p0 = pts[i];
                const p1 = pts[i + 1];
                const tx0 = i === 0 ? p1.x - p0.x : (p1.x - pts[i - 1].x) / 2;
                const ty0 = i === 0 ? p1.y - p0.y : (p1.y - pts[i - 1].y) / 2;
                const tx1 = i === pts.length - 2 ? p1.x - p0.x : (pts[i + 2].x - p0.x) / 2;
                const ty1 = i === pts.length - 2 ? p1.y - p0.y : (pts[i + 2].y - p0.y) / 2;
                curvePath += ` C ${p0.x + tx0 / 3},${p0.y + ty0 / 3} ${p1.x - tx1 / 3},${p1.y - ty1 / 3} ${p1.x},${p1.y}`;
            }
        }
        const fillPath = curvePath + ` L ${chartWidth},${chartHeight} L 0,${chartHeight} Z`;

        return { chartWidth, chartHeight, curvePath, fillPath, pts, gravityY, gravityTarget, forwardRows };
    }, [rows]);

    // ── 操作函数 ──────────────────────────────────────────
    const handleDelete = async (e, snapId) => {
        e.stopPropagation();
        if(!window.confirm('确定删除此快照？')) return;
        setSnapshots(prev => prev.filter(s => s.id !== snapId));
        if (expandedId === snapId) setExpandedId(null);
        await removeSnapshot(snapId);
        showToast('快照已删除');
    };

    const handleSaveSnapshot = async (newSnap) => {
        setSnapshots(prev => {
            const exists = prev.find(s => s.id === newSnap.id);
            if (exists) return prev.map(s => s.id === newSnap.id ? newSnap : s);
            return [...prev, newSnap];
        });
        setIsRecording(false);
        setEditingSnapshotId(null);
        await persistSnapshot(newSnap);
        showToast('资产快照已更新');
    };

    const handleAddAccount = async () => {
        if (!newAccName.trim()) return;
        const next = [...accounts, { id: `acc_${Date.now()}`, name: newAccName.trim() }];
        setAccounts(next);
        setNewAccName('');
        await persistAccounts(next);
    };

    if (!loaded) return <div style={{ textAlign:'center', marginTop:50, color:'#999' }}>加载中…</div>;

    return (
        <div className="flex-1 h-full overflow-y-auto px-6 py-8 lg:px-12 bg-surface text-primary antialiased relative">
            
            {/* 顶栏：大数字 + 核心按钮 */}
            <div className="flex flex-wrap items-end justify-between gap-6 mb-8">
                <div>
                    <div className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mb-2">Total Net Worth</div>
                    <div className="flex items-baseline font-mono-num leading-none tracking-tighter text-primary">
                        <span className="text-3xl font-medium text-on-surface-variant mr-1 self-start mt-1">¥</span>
                        <span className="text-6xl lg:text-7xl font-bold">{fmt(latestTotal)}</span>
                    </div>
                </div>
                
                <div className="flex gap-3">
                    {!archiveMode && (
                        <>

                    <button 
                        onClick={() => setIsManagingAcc(!isManagingAcc)}
                        className="px-4 py-2 rounded-xl border border-surface-variant text-sm font-semibold text-on-surface-variant hover:text-primary hover:bg-surface-variant/50 transition-colors"
                    >
                        管理账户
                    </button>
                    <button 
                        onClick={() => {
                            setEditingSnapshotId(null);
                            setFormDate(getTodayDateTime());
                            setFormBalances(snapshots.length > 0 ? { ...snapshots[snapshots.length - 1].balances } : {});
                            setIsRecording(true);
                        }}
                        className="px-5 py-2 rounded-xl bg-primary text-surface text-sm font-bold shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all flex items-center gap-2"
                    >
                        <i className="ri-camera-lens-fill text-lg"></i> 记录今日快照
                    </button>
                        </>
                    )}

                </div>
            </div>

            {/* 账户管理面板 */}
            {isManagingAcc && !archiveMode && (
                <div className="max-w-4xl mx-auto mb-8 p-6 rounded-2xl border border-surface-variant bg-surface-bright animate-fade-in-down">
                    <h3 className="text-sm font-bold text-primary mb-4">🏦 管理资产账户</h3>
                    <div className="flex gap-2 mb-4">
                        <input 
                            type="text" placeholder="输入新账户名称" value={newAccName} onChange={e => setNewAccName(e.target.value)}
                            className="flex-1 bg-surface border border-surface-variant rounded-xl px-4 py-3 text-sm focus:border-primary outline-none"
                            onKeyDown={e => e.key === 'Enter' && handleAddAccount()}
                        />
                        <button onClick={handleAddAccount} className="px-4 bg-primary text-surface rounded-xl font-bold text-sm">添加</button>
                    </div>
                    <div className="space-y-2">
                        {accounts.map(acc => (
                            <div key={acc.id} className="flex justify-between items-center px-4 py-3 bg-surface border border-surface-variant rounded-xl">
                                <span className="font-medium text-primary">{acc.name}</span>
                                <span className="text-[10px] text-outline">已建立档案</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 视觉革新：引力线折线图 */}
            {chartRender && (
                <div className="relative w-full h-[120px] mb-12 rounded-xl overflow-hidden bg-surface-bright border border-surface-variant">
                    <svg viewBox={`0 0 ${chartRender.chartWidth} ${chartRender.chartHeight}`} preserveAspectRatio="none" className="w-full h-full block">
                        <defs>
                            <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity="0.3"/>
                                <stop offset="100%" stopColor="#10b981" stopOpacity="0"/>
                            </linearGradient>
                        </defs>
                        {/* 引力线 */}
                        <line x1="0" y1={chartRender.gravityY} x2={chartRender.chartWidth} y2={chartRender.gravityY} stroke="#94a3b8" strokeWidth="1" strokeDasharray="5 5" opacity="0.5" />
                        <text x="10" y={chartRender.gravityY - 5} fill="#94a3b8" fontSize="12" fontFamily="monospace" fontWeight="bold">TARGET: {chartRender.gravityTarget / 1000}k</text>

                        <path d={chartRender.fillPath} fill="url(#chartGradient)" />
                        <path d={chartRender.curvePath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        
                        {hoverChartIdx != null && (
                            <line 
                                x1={chartRender.pts[hoverChartIdx].x} y1="0" 
                                x2={chartRender.pts[hoverChartIdx].x} y2={chartRender.chartHeight} 
                                stroke="#10b981" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" 
                            />
                        )}
                    </svg>

                    <div className="absolute inset-0 flex">
                        {chartRender.forwardRows.map((r, i) => (
                            <div key={r.id} className="flex-1 cursor-crosshair" onMouseEnter={() => setHoverChartIdx(i)} onMouseLeave={() => setHoverChartIdx(null)} />
                        ))}
                    </div>

                    {hoverChartIdx != null && (
                        <div 
                            className="absolute bottom-2 bg-inverse-surface text-surface px-3 py-1.5 rounded shadow-lg text-xs font-mono-num pointer-events-none z-10 transition-transform duration-75"
                            style={{ 
                                left: `${(hoverChartIdx / (chartRender.forwardRows.length - 1)) * 100}%`,
                                transform: hoverChartIdx > chartRender.forwardRows.length / 2 ? 'translateX(-100%)' : 'translateX(0)',
                                marginLeft: hoverChartIdx > chartRender.forwardRows.length / 2 ? '-10px' : '10px'
                            }}
                        >
                            <div className="font-bold text-white mb-0.5">{fmtDate(chartRender.forwardRows[hoverChartIdx].date)}</div>
                            <div className="text-secondary-fixed">¥ {fmt(chartRender.forwardRows[hoverChartIdx].total)}</div>
                        </div>
                    )}
                </div>
            )}

            {/* 时间线：可折叠卡片列表 */}
            <div className="max-w-4xl mx-auto space-y-4">
                {/* 内联录入卡片 */}
                {isRecording && (
                    <div className="rounded-2xl border-2 border-primary bg-surface-bright shadow-[0_0_20px_rgba(24,31,33,0.05)] p-6 mb-8 animate-fade-in-down">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-surface-variant border-dashed">
                            <div className="flex items-center gap-4">
                                <h3 className="text-lg font-bold text-primary">{editingSnapshotId ? '📸 修改快照' : '📸 记录快照'}</h3>
                                <input 
type="datetime-local" value={formDate} onChange={e => setFormDate(e.target.value)}
                                    className="bg-transparent text-sm font-mono-num font-bold text-on-surface-variant outline-none cursor-pointer"
                                />
                            </div>
                            <button onClick={() => { setIsRecording(false); setEditingSnapshotId(null); }} className="text-outline hover:text-error transition-colors"><i className="ri-close-line text-xl"></i></button>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-y-6 gap-x-4 mb-8">
                            {accounts.map((acc, index) => (
                                <div key={acc.id} className="flex flex-col gap-1.5">
                                    <label className="text-xs font-medium text-outline pl-1">{acc.name}</label>
                                    <div className="relative flex items-center">
                                        <span className="absolute left-3 text-outline font-mono-num text-sm">¥</span>
                                        <input 
                                            type="number"
                                            value={formBalances[acc.id] ?? ''}
                                            onChange={e => setFormBalances(p => ({ ...p,[acc.id]: e.target.value }))}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    const final = {};
                                                    accounts.forEach(a => { const v = parseFloat(formBalances[a.id]); if (!isNaN(v) && v !== 0) final[a.id] = v; });
                                                    handleSaveSnapshot({ id: editingSnapshotId || `snap_${Date.now()}`, date: formDate, balances: final });
                                                }
                                            }}
                                            className="w-full bg-surface border border-surface-variant rounded-xl pl-7 pr-3 py-2 text-sm font-mono-num font-bold text-primary focus:border-primary outline-none transition-colors"
                                            placeholder="0.00"
                                            autoFocus={index === 0}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        
                        <div className="flex justify-end">
                            <button 
                                onClick={() => {
                                    const final = {};
                                    accounts.forEach(a => { const v = parseFloat(formBalances[a.id]); if (!isNaN(v) && v !== 0) final[a.id] = v; });
                                    handleSaveSnapshot({ id: editingSnapshotId || `snap_${Date.now()}`, date: formDate, balances: final });
                                }}
                                className="px-6 py-2 bg-primary text-surface rounded-xl font-bold text-sm hover:shadow-lg transition-all"
                            >
                                保存入账 (Enter)
                            </button>
                        </div>
                    </div>
                )}

                {rows.map((row, idx) => {
                    const isExpanded = expandedId === row.id;
                    const isLatest = idx === 0;

                    return (
                        <div 
                            key={row.id} 
                            className={`rounded-2xl border transition-all duration-300 overflow-hidden ${isExpanded ? 'border-primary shadow-md' : 'border-surface-variant hover:border-outline-variant bg-surface-bright'}`}
                        >
                            {/* 卡片头部 (Summary) */}
                            <div 
                                className="flex flex-wrap items-center justify-between p-5 cursor-pointer select-none"
                                onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            >
                                <div className="flex items-center gap-6 min-w-[200px]">
                                    <div className="flex flex-col">
                                        <span className={`text-lg font-bold font-mono-num ${isLatest ? 'text-primary' : 'text-on-surface-variant'}`}>{fmtDate(row.date)}</span>
                                        <span className="text-[10px] text-outline mt-0.5">{row.date.slice(0,4)}年</span>
                                    </div>
                                    <div className="w-px h-8 bg-surface-variant"></div>
                                    <div className="flex flex-col">
                                        <span className="text-sm font-medium text-outline mb-0.5">总资产</span>
                                        <span className={`text-xl font-bold font-mono-num ${isLatest ? 'text-secondary' : 'text-primary'}`}>{fmt(row.total)}</span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-8 mt-2 sm:mt-0">
                                    {row.actualDiff != null && (
                                        <div className="flex items-center gap-4 sm:gap-6 border-l border-surface-variant pl-4 sm:pl-6 ml-2">
                                            {/* 1. 账单明细总和 */}
                                            {row.recordedDiff != null && (
                                                <div className="flex-col items-end hidden sm:flex">
                                                    <span className="text-[10px] text-outline uppercase mb-0.5">账单统计</span>
                                                    <span className={`font-mono-num font-bold text-sm ${row.recordedDiff >= 0 ? 'text-secondary' : 'text-on-surface-variant'}`}>
                                                        {fmtDiff(row.recordedDiff)}
                                                    </span>
                                                </div>
                                            )}
                                            
                                            {/* 2. 实际资产变动 */}
                                            <div className="flex flex-col items-end">
                                                <span className="text-[10px] text-outline uppercase mb-0.5">实际变动</span>
                                                <span className={`font-mono-num font-bold text-base ${row.actualDiff >= 0 ? 'text-secondary' : 'text-error'}`}>
                                                    {fmtDiff(row.actualDiff)}
                                                </span>
                                            </div>

                                            {/* 3. 平账误差 */}
                                            {row.untrackedDiff != null && (
                                                <div className={`flex flex-col items-end px-3 py-1 rounded-lg ${Math.abs(row.untrackedDiff) < 0.05 ? 'bg-secondary/10' : 'bg-error/10'}`}>
                                                    <span className={`text-[10px] uppercase mb-0.5 ${Math.abs(row.untrackedDiff) < 0.05 ? 'text-secondary' : 'text-error'}`}>
                                                        {Math.abs(row.untrackedDiff) < 0.05 ? '完美平账' : '平账误差'}
                                                    </span>
                                                    <span className={`font-mono-num font-bold text-sm ${Math.abs(row.untrackedDiff) < 0.05 ? 'text-secondary' : 'text-error'}`}>
                                                        {fmtDiff(row.untrackedDiff)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    
                                    <div className="flex items-center gap-2">
                                        {!archiveMode && (
                                            <>

                                        <button 
                                            onClick={(e) => { 
                                                e.stopPropagation(); 
                                                setEditingSnapshotId(row.id);
                                                setFormDate(row.date);
                                                setFormBalances(row.balances || {});
                                                setIsRecording(true);
                                            }}
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-variant hover:text-primary transition-colors"
                                        >
                                            <i className="ri-edit-line text-lg"></i>
                                        </button>
                                        <button 
                                            onClick={(e) => handleDelete(e, row.id)}
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-error/10 hover:text-error transition-colors"
                                        >
                                            <i className="ri-delete-bin-line text-lg"></i>
                                        </button>
                                        </>
                                        )}
                                        <i className={`ri-arrow-down-s-line text-xl text-outline transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}></i>
                                    </div>
                                </div>
                            </div>

                            {/* 展开的账户明细 (Details Grid) */}
                            <div 
                                className="transition-all duration-300 ease-in-out bg-surface"
                                style={{ maxHeight: isExpanded ? '1000px' : '0', opacity: isExpanded ? 1 : 0 }}
                            >
                                <div className="p-6 border-t border-surface-variant border-dashed">
                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-y-6 gap-x-4">
                                        {accounts.map(acc => {
                                            const val = row.balances?.[acc.id];
                                            if (!val) return null;
                                            return (
                                                <div key={acc.id} className="flex flex-col">
                                                    <span className="text-xs text-outline mb-1 font-medium">{acc.name}</span>
                                                    <span className="text-base font-bold font-mono-num text-primary">{fmt(val)}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

        </div>
    );
});

export default Assets;