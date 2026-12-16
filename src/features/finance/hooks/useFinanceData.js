// ============================================================
// Finance Pro — useFinanceData
// 核心数据 hook：持有 data state + Firebase CRUD
// 供 FinanceContext 使用，不直接在组件中调用（只在 index.jsx 调用一次）
// ============================================================

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { db } from '../../../lib/firebase';
import {
    collection, doc,
    getDoc, getDocs,
    setDoc,
    writeBatch,
    query, where,
    arrayUnion,
} from 'firebase/firestore';
import { INITIAL_DATA, DEFAULT_CATS } from '../utils/constants';
import { getDomainForCat } from '../utils/catMap';
import { normalizeAccounts, getTypeAccount, applyTxImpact } from '../utils/accounts';
import { getFinanceArchive } from '../archive/archiveMode';

// ── 年份分片 ────────────────────────────────────────────────
// 交易按 date 的 YYYY 前缀分年；不额外给每条数据加 year 字段。
function txYear(tx) {
    const m = String(tx?.date || '').match(/^(\d{4})/);
    return m ? m[1] : '';
}

function yearsFromTxs(txs) {
    const set = new Set();
    (txs || []).forEach(t => { const y = txYear(t); if (y) set.add(y); });
    return [...set].sort();
}

function mergeTxs(a, b) {
    const map = new Map();
    (a || []).forEach(t => map.set(String(t.id), t));
    (b || []).forEach(t => map.set(String(t.id), t));
    return [...map.values()].sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
}

const YEAR_START = (year) => `${year}-01-01`;
const YEAR_END_EXCLUSIVE = (year) => `${Number(year) + 1}-01-01`;

async function fetchYearTxs(year) {
    const snap = await getDocs(query(
        collection(db, 'transactions'),
        where('date', '>=', YEAR_START(year)),
        where('date', '<', YEAR_END_EXCLUSIVE(year)),
    ));
    const list = [];
    snap.forEach(d => {
        const raw = d.data();
        list.push(raw.id ? raw : { ...raw, id: d.id });
    });
    return list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

// ── 封存副本：直接把内嵌数据整理成运行时结构 ─────────────────
function buildArchiveInitialData(archive) {
    const src = archive?.data || {};
    const d = { ...INITIAL_DATA, ...src };
    if (!Array.isArray(d.cats) || d.cats.length === 0) d.cats = DEFAULT_CATS.map(c => ({ ...c }));
    if (!Array.isArray(d.acc)) d.acc = [];
    if (!Array.isArray(d.tpls)) d.tpls = [];
    if (!Array.isArray(d.txs)) d.txs = [];
    if (!Array.isArray(d.history)) d.history = [];
    if (!Array.isArray(d.subs)) d.subs = [];
    if (!Array.isArray(d.memoBlocks)) d.memoBlocks = [];
    if (!d.rules || typeof d.rules !== 'object') d.rules = {};
    return d;
}

// ── 数据迁移（旧格式兼容）────────────────────────────────────
function migrateOldData(loadedData) {
    const d = { ...INITIAL_DATA, ...loadedData };

    if (!d.history) d.history = [];
    if (!d.subs) d.subs = [];
    if (!d.rules) d.rules = {};
    if (!d.cats || !d.cats.length) d.cats = DEFAULT_CATS.map(c => ({ ...c }));
    if (!d.txs) d.txs = [];
    if (!d.memoBlocks) d.memoBlocks = [];

    // ── 旧格式 cat 迁移（id 非 cat_ 开头 → 新 id）──────────
    const hasOldFormat = d.cats.some(c => !c.id.startsWith('cat_'));
    if (hasOldFormat) {
        const idMap = {};
        d.cats = d.cats.map((c, idx) => {
            const newId = c.id.startsWith('cat_') ? c.id : `cat_mig_${Date.now()}_${idx}`;
            idMap[c.id] = newId;
            return {
                id: newId,
                name: c.gameName || c.label || c.id,
                icon: c.icon || '📌',
                color: c.color || '#999',
                group: c.group || '其他',
                type: c.type || 'expense',
                domain: c.domain || getDomainForCat(d.cats, c.id),
                sort: c.sort || 0,
            };
        });
        // 同步修复流水里的 cat2
        if (d.txs) {
            d.txs.forEach(t => {
                if (t.cat2 && idMap[t.cat2]) t.cat2 = idMap[t.cat2];
            });
        }
    }

    // ── 一级分类的图表配色（取该组 sort 最小的二级分类颜色）──
    // 三组支出都不再用"警告色"：生存=靛蓝（稳）、生活=杏桃（暖）、事件=紫罗兰（彩）。
    // 旧版默认色和上一版过渡色都一并升级；用户自己调过的其它颜色保持不动。
    const CAT_COLOR_UPGRADES = {
        cat_e001: { from: ['#FF6B6B', '#B85A43'], to: '#4F6D9A' }, // 生存底座
        cat_e005: { from: ['#94A3B8', '#5F7E96'], to: '#D99868' }, // 生活消耗
        cat_e007: { from: ['#FECA57', '#D2A244'], to: '#8A6BB0' }, // 事件支出
    };
    d.cats = d.cats.map(c => {
        const upgrade = CAT_COLOR_UPGRADES[c.id];
        if (!upgrade) return c;
        const current = String(c.color || '').trim().toUpperCase();
        return upgrade.from.includes(current) ? { ...c, color: upgrade.to } : c;
    });

    // 账户归并成"支出账户 / 收入账户"两个桶（不区分账户、不做账间转账）。
    // 旧数据里的多个账户会合并：余额总和并入支出账户。
    // 注意：不要再把 id 强转成数字——这两个账户的 id 是字符串。
    d.acc = normalizeAccounts(d.acc);

    // 旧流水的 accId 可能指向已不存在的账户：按收支类型归到对应桶，
    // 这样之后删除/改金额时余额还能落到正确账户上。
    const accIds = new Set(d.acc.map(a => String(a.id)));
    (d.txs || []).forEach(t => {
        if (!t.accId || t.accId === 'auto') return;
        if (!accIds.has(String(t.accId))) {
            t.accId = getTypeAccount(d.acc, t.type)?.id ?? d.acc[0]?.id;
        }
    });

    // 订阅 cat2 修复
    if (d.subs) {
        d.subs.forEach(s => {
            if (!s.cat2) s.cat2 = '平账支出';
        });
    }

    return d;
}

// ── Firestore 写入前清理（删除 undefined / UI 临时字段）──────
function sanitizeForFirestore(obj) {
    const uiOnlyFields = new Set(['mode', 'dir', 'realType', 'isIgnored', 'source']);
    const cleaned = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v === undefined || v === null) continue;
        if (uiOnlyFields.has(k)) continue;
        cleaned[k] = v;
    }
    return cleaned;
}

// ════════════════════════════════════════════════════════════
export function useFinanceData(showToast) {
    // 封存副本：整份数据来自内嵌 JSON，不读也不写 Firestore
    const archive = getFinanceArchive();
    const archiveMode = Boolean(archive);

    const [data, setData] = useState(() => (
        archiveMode
            ? buildArchiveInitialData(archive)
            : {
                ...INITIAL_DATA,
                cats: DEFAULT_CATS.map(c => ({ ...c })),
                acc: INITIAL_DATA.acc.map(a => ({ ...a })),
                tpls: INITIAL_DATA.tpls.map(t => ({ ...t })),
            }
    ));
    const [loading, setLoading] = useState(false);

    // ── 年份索引 / 已加载年份 ───────────────────────────────
    // config/finance_years 只存年份列表，不存明细；明细按年用 date 范围查询。
    const archiveYears = archiveMode ? yearsFromTxs(archive.data?.txs) : [];
    const [availableYears, setAvailableYears] = useState(() => archiveYears);
    const yearsRef = useRef(availableYears);
    const loadedYearsRef = useRef(new Set(archiveYears));
    const yearLoadsRef = useRef(new Map());
    useEffect(() => { yearsRef.current = availableYears; }, [availableYears]);

    // 最新 data 的引用：写入时需要读 cats/acc，但不想把异步副作用塞进
    // setState 的 updater（StrictMode 下 updater 会被调用两次，可能重复写库）。
    const dataRef = useRef(data);
    useEffect(() => { dataRef.current = data; }, [data]);

    // 封存副本：所有云端写入都被拦截。组件层仍可本地交互，但关闭页面即丢弃。
    const blockArchiveWrite = useCallback((label = '修改') => {
        showToast(`📦 封存副本只读：${label}不会保存`, 'error');
    }, [showToast]);
    const assertWritable = useCallback((label = '修改') => {
        if (!archiveMode) return;
        blockArchiveWrite(label);
        throw new Error('FINANCE_ARCHIVE_READ_ONLY');
    }, [archiveMode, blockArchiveWrite]);

    // ── 按年加载（懒加载核心）────────────────────────────
    const persistYearsToIndex = useCallback((newYears) => {
        if (archiveMode || !newYears || newYears.length === 0) return;
        setDoc(doc(db, 'config', 'finance_years'), {
            years: arrayUnion(...newYears),
            updatedAt: new Date().toISOString(),
        }, { merge: true }).catch(e => console.error('年份索引保存失败', e));
    }, [archiveMode]);

    // 同一年的并发请求会复用同一个 Promise；成功后才标记为已加载，
    // 查询失败不会把年份“永久标记为已加载”，用户可以重试。
    const loadYears = useCallback(async (yearList) => {
        if (archiveMode) return dataRef.current.txs;

        const wanted = [...new Set((yearList || []).map(String).filter(y => /^\d{4}$/.test(y)))];
        const tasks = [];
        wanted.forEach(y => {
            if (loadedYearsRef.current.has(y)) return;
            let p = yearLoadsRef.current.get(y);
            if (!p) {
                p = fetchYearTxs(y)
                    .then(list => {
                        loadedYearsRef.current.add(y);
                        return list;
                    })
                    .finally(() => { yearLoadsRef.current.delete(y); });
                yearLoadsRef.current.set(y, p);
            }
            tasks.push(p);
        });

        if (tasks.length === 0) return dataRef.current.txs;

        try {
            const lists = await Promise.all(tasks);
            const incoming = lists.flat();
            // 只有真正查到交易的年份才进入全局年份索引；点开一个空年份不会污染索引。
            const yearsWithData = [...new Set(incoming.map(txYear).filter(Boolean))];
            const mergedYears = [...new Set([...yearsRef.current, ...yearsWithData])].sort();
            yearsRef.current = mergedYears;
            setAvailableYears(mergedYears);
            persistYearsToIndex(mergedYears);
            setData(prev => ({ ...prev, txs: mergeTxs(prev.txs, incoming) }));
            return mergeTxs(dataRef.current.txs, incoming);
        } catch (e) {
            console.error('按年份加载失败', e);
            showToast(`加载 ${wanted.join('/')} 年数据失败: ${e.message}`, 'error');
            return dataRef.current.txs;
        }
    }, [archiveMode, persistYearsToIndex, showToast]);

    const loadYear = useCallback((year) => loadYears([year]), [loadYears]);
    const loadAllYears = useCallback(() => loadYears(yearsRef.current), [loadYears]);

    // 新写入/导入的交易若属于新年份，同步扩展年份索引（不写每条数据的 year）
    const registerYears = useCallback((list) => {
        const ys = [...new Set((list || []).map(String).filter(y => /^\d{4}$/.test(y)))];
        if (ys.length === 0) return;
        const newYears = ys.filter(y => !yearsRef.current.includes(y));
        if (newYears.length > 0) {
            const next = [...yearsRef.current, ...newYears].sort();
            yearsRef.current = next;
            setAvailableYears(next);
            persistYearsToIndex(next);
        }
        // 注意：不要在这里把年份标记为“已完整加载”。
        // addTx 可能只带来该年份的一条交易，其它历史交易还在云端；
        // 标记已加载会导致点年份时跳过查询、只显示这一条。
    }, [persistYearsToIndex]);

    // ── Firebase: 加载 ────────────────────────────────────
    const loadFromFirebase = useCallback(async () => {
        if (archiveMode) return dataRef.current;
        setLoading(true);
        try {
            // 1. 加载配置（账户/模版/规则/订阅/历史/分类）
            const configSnap = await getDoc(doc(db, 'config', 'finance_config'));
            let loadedData = { ...INITIAL_DATA, cats: DEFAULT_CATS.map(c => ({ ...c })) };

            // memoBlocks 字段"存在"即视为已由新逻辑接管（哪怕是空数组）：
            // 只有字段完全缺失时才跑旧版备忘录迁移，否则用户把备忘录全部
            // 清空并保存 [] 之后，刷新又会被 config/notes 里的旧内容灌回来。
            const hasMemoField = configSnap.exists() && Array.isArray(configSnap.data().memoBlocks);

            if (configSnap.exists()) {
                const cfg = configSnap.data();
                if (cfg.acc && cfg.acc.length) loadedData.acc = cfg.acc;
                if (cfg.tpls && cfg.tpls.length) loadedData.tpls = cfg.tpls;
                if (cfg.rules) loadedData.rules = cfg.rules;
                if (cfg.subs) loadedData.subs = cfg.subs;
                if (cfg.history) loadedData.history = cfg.history;
                if (cfg.cats && cfg.cats.length) loadedData.cats = cfg.cats;
                if (cfg.memoBlocks && cfg.memoBlocks.length) loadedData.memoBlocks = cfg.memoBlocks;
            }

            // 2. 年份索引 + 默认只加载最近一年
            //    首次升级时没有索引：做一次全量扫描建立索引（一次性）。
            const metaRef = doc(db, 'config', 'finance_years');
            let yearList = [];
            let metaExists = false;
            try {
                const metaSnap = await getDoc(metaRef);
                if (metaSnap.exists() && Array.isArray(metaSnap.data().years)) {
                    yearList = [...new Set(metaSnap.data().years.map(String).filter(y => /^\d{4}$/.test(y)))].sort();
                    metaExists = true;
                }
            } catch (e) {
                console.warn('年份索引读取失败，回退到全量扫描', e);
            }

            let fullDocs = null;
            if (!metaExists) {
                const allSnap = await getDocs(collection(db, 'transactions'));
                fullDocs = allSnap.docs.map(d => {
                    const raw = d.data();
                    return raw.id ? raw : { ...raw, id: d.id };
                });
                yearList = yearsFromTxs(fullDocs);
                setDoc(metaRef, {
                    years: yearList,
                    updatedAt: new Date().toISOString(),
                }, { merge: true }).catch(e => console.error('年份索引初始化失败', e));
            }

            const currentYear = String(new Date().getFullYear());
            const defaultYear = yearList.includes(currentYear)
                ? currentYear
                : (yearList[yearList.length - 1] || currentYear);
            const allYears = [...new Set([...yearList, defaultYear])].sort();
            yearsRef.current = allYears;
            setAvailableYears(allYears);

            let defaultTxs;
            if (fullDocs) {
                defaultTxs = fullDocs.filter(t => txYear(t) === defaultYear);
                defaultTxs.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
            } else {
                defaultTxs = await fetchYearTxs(defaultYear);
            }
            loadedYearsRef.current = new Set([defaultYear]);
            loadedData.txs = defaultTxs;

            // 3. 旧版独立备忘录 → memoBlocks（只迁移一次：字段存在就不再迁移）
            if (!hasMemoField) {
                try {
                    const oldNotesSnap = await getDoc(doc(db, 'config', 'notes'));
                    if (oldNotesSnap.exists()) {
                        const oldContent = oldNotesSnap.data().content || '';
                        if (oldContent.trim()) {
                            const d = new Date();
                            const y = d.getFullYear();
                            const m = String(d.getMonth() + 1).padStart(2, '0');
                            const day = String(d.getDate()).padStart(2, '0');
                            const todayStr = `${y}.${m}.${day}`;
                            loadedData.memoBlocks = [{ date: todayStr, text: oldContent.trim() }];
                        }
                    }
                } catch { /* 忽略旧文档读取失败 */ }
            }

            const migrated = migrateOldData(loadedData);
            setData(migrated);
            return migrated;
        } catch (e) {
            console.error('Firebase 加载失败', e);
            showToast('⚠️ 云端加载失败，使用本地默认数据', 'error');
            throw e;
        } finally {
            setLoading(false);
        }
    }, [archiveMode, showToast]);

    // ── Firebase: 保存配置 ────────────────────────────────
    // 注意：这里不再写 memoBlocks。备忘录由 Notes 用字段级 merge 单独保存，
    // 整包写入会把渲染期的备忘录快照覆盖回云端——尤其在云端加载失败、
    // 本地退回空 memoBlocks 后随手改个分类，就会把云端的备忘录清空。
    const saveConfigToFirebase = useCallback(async (currentData) => {
        if (archiveMode) return;
        await setDoc(doc(db, 'config', 'finance_config'), {
            acc: currentData.acc,
            tpls: currentData.tpls,
            rules: currentData.rules,
            subs: currentData.subs,
            history: currentData.history,
            cats: currentData.cats,
            updatedAt: new Date().toISOString(),
        });
    }, [archiveMode]);

    const saveData = useCallback((currentData) => {
        if (archiveMode) {
            blockArchiveWrite('分类 / 模板 / 规则修改');
            return;
        }
        saveConfigToFirebase(currentData).catch(e => {
            console.error('Config 保存失败', e);
            showToast('云端同步失败: ' + e.message, 'error');
        });
    }, [archiveMode, blockArchiveWrite, saveConfigToFirebase, showToast]);

    // ── 只更新备忘录字段（字段级 merge）──────────────────────
    // 备忘录是高频自动保存，若走 saveData 会把本地的 acc / rules / cats /
    // subs 整包快照一起写回云端：多端或多标签页同时编辑时，会互相覆盖与
    // 备忘录无关的数据。这里只 merge memoBlocks，其它字段一律不动。
    const saveMemoBlocks = useCallback((memoBlocks) => {
        // 封存副本：备忘录可继续输入，但不落库，也不弹提示打断阅读
        if (archiveMode) return;
        setDoc(doc(db, 'config', 'finance_config'), {
            memoBlocks,
            updatedAt: new Date().toISOString(),
        }, { merge: true }).catch(e => {
            console.error('备忘录保存失败', e);
            showToast('备忘录同步失败: ' + e.message, 'error');
        });
    }, [archiveMode, showToast]);

    // ── Firebase: 写入单条交易 ────────────────────────────
    // 失败时抛出：调用方（快速记账等）要据此回滚/提示，不能"显示成功但云端没有"
    const writeTxToFirebase = useCallback(async (tx, cats) => {
        assertWritable('记账');
        const txId = String(tx.id);
        const rawObj = {
            ...tx,
            id: txId,
            domain: getDomainForCat(cats, tx.cat2),
            createdAt: tx.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        const txObj = sanitizeForFirestore(rawObj);
        try {
            await setDoc(doc(db, 'transactions', txId), txObj);
        } catch (e) {
            console.error('TX 写入失败', e);
            showToast('云端写入失败: ' + e.message, 'error');
            throw e;
        }
        return txObj;
    }, [assertWritable, showToast]);

    // ── addTx：写入单条交易并同步内存状态 ─────────────────
    const addTx = useCallback(async (txData) => {
        assertWritable('记账');
        const txId = String(txData.id || (Date.now() + Math.random()));
        const tx = { ...txData, id: txId };
        const txObj = await writeTxToFirebase(tx, dataRef.current.cats || []);

        setData(prev => {
            const txs = [...prev.txs];
            const existIdx = txs.findIndex(t => String(t.id) === txId);
            if (existIdx >= 0) txs[existIdx] = txObj;
            else txs.push(txObj);
            return { ...prev, txs };
        });
        registerYears([txYear(txObj)]);
        return txObj;
    }, [assertWritable, registerYears, writeTxToFirebase]);

    // ── addTxWithAccount：交易 + 账户余额一次批写 ──────────
    // 快速记账用：交易文档和 config.acc 放在同一个 writeBatch 里，
    // 要么都成功、要么都失败；避免"账记上了、余额没落库"的旧问题。
    const addTxWithAccount = useCallback(async (txData, accId, delta) => {
        assertWritable('快速记账');
        const txId = String(txData.id || (Date.now() + Math.random()));
        const tx = { ...txData, id: txId };
        const cats = dataRef.current.cats || [];
        const now = new Date().toISOString();

        const txObj = sanitizeForFirestore({
            ...tx,
            domain: getDomainForCat(cats, tx.cat2),
            createdAt: tx.createdAt || now,
            updatedAt: now,
        });
        const nextAcc = (dataRef.current.acc || []).map(a =>
            String(a.id) === String(accId)
                ? { ...a, bal: (Number(a.bal) || 0) + (Number(delta) || 0) }
                : a
        );

        const batch = writeBatch(db);
        batch.set(doc(db, 'transactions', txId), txObj);
        batch.set(doc(db, 'config', 'finance_config'), { acc: nextAcc, updatedAt: now }, { merge: true });
        try {
            await batch.commit();
        } catch (e) {
            console.error('快速记账写入失败', e);
            showToast('记账失败: ' + e.message, 'error');
            throw e;
        }

        setData(prev => {
            const txs = [...prev.txs];
            const existIdx = txs.findIndex(t => String(t.id) === txId);
            if (existIdx >= 0) txs[existIdx] = txObj;
            else txs.push(txObj);
            return { ...prev, txs, acc: nextAcc };
        });
        registerYears([txYear(txObj)]);
        return txObj;
    }, [assertWritable, registerYears, showToast]);

    // ── addTxBatch：批量写入（账单导入用）────────────────
    const addTxBatch = useCallback(async (txList) => {
        assertWritable('批量导入');
        const BATCH_SIZE = 499;
        let txObjs = [];
        let currentCats = [];

        // 先拿到 cats
        await new Promise(resolve => {
            setData(prev => { currentCats = prev.cats; resolve(); return prev; });
        });

        txList.forEach(tx => {
            const txId = String(tx.id);
            txObjs.push({
                ...tx,
                id: txId,
                domain: getDomainForCat(currentCats, tx.cat2),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            });
        });

        // 先批量更新本地 state
        setData(prev => {
            const txs = [...prev.txs];
            txObjs.forEach(txObj => {
                const existIdx = txs.findIndex(t => String(t.id) === txObj.id);
                if (existIdx >= 0) txs[existIdx] = txObj;
                else txs.push(txObj);
            });
            return { ...prev, txs };
        });

        registerYears(txObjs.map(txYear));

        // 分批写 Firebase
        for (let i = 0; i < txObjs.length; i += BATCH_SIZE) {
            const batchWrite = writeBatch(db);
            txObjs.slice(i, i + BATCH_SIZE).forEach(txObj => {
                batchWrite.set(doc(db, 'transactions', txObj.id), sanitizeForFirestore(txObj));
            });
            try {
                await batchWrite.commit();
            } catch (e) {
                console.error('批量写入失败', e);
                showToast('云端批量写入失败: ' + e.message, 'error');
            }
        }
        return txObjs;
    }, [assertWritable, registerYears, showToast]);

    // ── delTx ─────────────────────────────────────────────
    // 删除交易与回滚账户余额放进同一个 batch：之前只删交易、
    // 余额只在本地 setState（不落库），刷新后余额会“复活”。
    const delTx = useCallback(async (txOrId) => {
        assertWritable('删除交易');
        const snapshot = dataRef.current;
        const asObject = txOrId && typeof txOrId === 'object';
        const id = String(asObject ? txOrId.id : txOrId);
        const tx = asObject
            ? txOrId
            : snapshot.txs.find(t => String(t.id) === id);
        const nextAcc = tx ? applyTxImpact(snapshot.acc, tx, -1) : snapshot.acc;
        const now = new Date().toISOString();

        const batch = writeBatch(db);
        batch.delete(doc(db, 'transactions', id));
        if (tx) {
            batch.set(doc(db, 'config', 'finance_config'), {
                acc: nextAcc,
                updatedAt: now,
            }, { merge: true });
        }

        try {
            await batch.commit();
        } catch (e) {
            console.error('TX 删除失败', e);
            showToast('云端删除失败: ' + e.message, 'error');
            throw e;
        }

        setData(prev => ({
            ...prev,
            acc: nextAcc,
            txs: prev.txs.filter(t => String(t.id) !== id),
        }));
    }, [assertWritable, showToast]);

    // ── updateTxWithAccount：编辑交易 + 修正两个账户桶 ────────
    // 先回滚旧交易对账户的影响，再应用新交易；这样改金额、
    // 改收支类型（支出 ↔ 收入）时余额都能正确迁移，并与交易
    // 文档一起原子写入 Firestore。
    const updateTxWithAccount = useCallback(async (prevTx, nextTx) => {
        assertWritable('修改交易');
        const snapshot = dataRef.current;
        const cats = snapshot.cats || [];
        const prev = snapshot.txs.find(t => String(t.id) === String(prevTx?.id)) || prevTx;
        const id = String(nextTx?.id ?? prev?.id);
        const now = new Date().toISOString();

        const normalized = {
            ...nextTx,
            id,
            createdAt: prev?.createdAt || nextTx?.createdAt || now,
            updatedAt: now,
            domain: getDomainForCat(cats, nextTx?.cat2),
        };

        // 两个桶账户：收入/支出按类型落到对应账户；平账按方向落桶
        if (normalized.type === 'income' || normalized.type === 'expense') {
            const target = getTypeAccount(snapshot.acc, normalized.type);
            if (target) normalized.accId = target.id;
        } else if (normalized.type === 'adjust') {
            const isInc = normalized.diffDir === 'inc' || normalized.cat2 === '平账收入';
            const target = getTypeAccount(snapshot.acc, isInc ? 'income' : 'expense');
            if (target) normalized.accId = target.id;
        }

        const txObj = sanitizeForFirestore(normalized);
        let nextAcc = snapshot.acc;
        if (prev) nextAcc = applyTxImpact(nextAcc, prev, -1);
        nextAcc = applyTxImpact(nextAcc, txObj, 1);

        const batch = writeBatch(db);
        batch.set(doc(db, 'transactions', id), txObj);
        batch.set(doc(db, 'config', 'finance_config'), {
            acc: nextAcc,
            updatedAt: now,
        }, { merge: true });

        try {
            await batch.commit();
        } catch (e) {
            console.error('TX 更新失败', e);
            showToast('云端更新失败: ' + e.message, 'error');
            throw e;
        }

        setData(state => ({
            ...state,
            acc: nextAcc,
            txs: state.txs.map(t => (String(t.id) === id ? txObj : t)),
        }));
        registerYears([txYear(txObj)]);
        return txObj;
    }, [assertWritable, registerYears, showToast]);

    // ── updateAcc：更新账户余额 ────────────────────────────
    const updateAcc = useCallback((accId, delta) => {
        setData(prev => ({
            ...prev,
            acc: prev.acc.map(a =>
                a.id === accId ? { ...a, bal: (a.bal || 0) + delta } : a
            ),
        }));
    }, []);

    // ── updateHistory：记录月末净资产快照 ─────────────────
    const updateHistory = useCallback(() => {
        setData(prev => {
            const currentTotal = prev.acc.reduce((s, a) => s + (a.bal || 0), 0);
            const curM = new Date().toISOString().slice(0, 7);
            const history = [...prev.history];
            const idx = history.findIndex(h => h.month === curM);
            if (idx >= 0) history[idx] = { ...history[idx], val: currentTotal };
            else history.push({ month: curM, val: currentTotal });
            history.sort((a, b) => a.month.localeCompare(b.month));
            return { ...prev, history };
        });
    }, []);

    // ── checkSubs：检查周期订阅到期自动入账 ───────────────
    const checkSubs = useCallback(() => {
        if (archiveMode) return;
        setData(prev => {
            if (!prev.subs || prev.subs.length === 0) return prev;
            const today = new Date().toISOString().slice(0, 10);
            let changed = false;
            const newSubs = prev.subs.map(s => {
                if (!s.nextDate || s.nextDate > today || s.paused) return s;
                changed = true;
                // 计算下次日期
                const next = new Date(s.nextDate);
                if (s.cycle === 'monthly') next.setMonth(next.getMonth() + 1);
                else if (s.cycle === 'weekly') next.setDate(next.getDate() + 7);
                else if (s.cycle === 'yearly') next.setFullYear(next.getFullYear() + 1);
                return { ...s, nextDate: next.toISOString().slice(0, 10) };
            });
            if (!changed) return prev;
            showToast('📅 周期订阅已自动处理');
            return { ...prev, subs: newSubs };
        });
    }, [archiveMode, showToast]);

    // ── 更新 data 的通用方法（用于弹窗保存等）────────────
    const updateData = useCallback((updater) => {
        setData(prev => {
            const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
            return next;
        });
    }, []);

    return useMemo(() => ({
        data,
        setData,
        updateData,
        loading,
        archiveMode,
        archiveMeta: archive,
        availableYears,
        loadYear,
        loadYears,
        loadAllYears,
        loadFromFirebase,
        saveData,
        saveMemoBlocks,
        addTx,
        addTxWithAccount,
        addTxBatch,
        delTx,
        updateTxWithAccount,
        updateAcc,
        updateHistory,
        checkSubs,
    }), [
        data,
        loading,
        archiveMode,
        archive,
        availableYears,
        loadYear,
        loadYears,
        loadAllYears,
        setData,
        updateData,
        loadFromFirebase,
        saveData,
        saveMemoBlocks,
        addTx,
        addTxWithAccount,
        addTxBatch,
        delTx,
        updateTxWithAccount,
        updateAcc,
        updateHistory,
        checkSubs,
    ]);
}
