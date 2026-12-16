// src/features/finance/hooks/useFifoData.js
import { useState, useEffect, useMemo, useCallback } from 'react';
import { FinanceDB } from '../../../lib/db';
import { useFinance } from '../index'; // 直接接入你主应用的上下文
import { doc, deleteDoc, setDoc } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { getFinanceArchive } from '../archive/archiveMode';

// ISO 8601: W1 是包含该年第一个星期四的那一周
function isoW1Monday(year) {
  const jan4 = new Date(year, 0, 4);
  const dow = (jan4.getDay() + 6) % 7;
  return new Date(year, 0, 4 - dow);
}

export function useFifoData() {
  // 核心改动 1：直接从主应用获取全部数据和方法
  const {
    data, setData, updateData, showToast,
    availableYears: metaYears, loadYear,
  } = useFinance();
  const allTxs = useMemo(() => data?.txs || [], [data]);
  const archive = getFinanceArchive();

  // 1. 年份列表：优先用全局年份索引（config/finance_years），
  //    否则退回当前内存里已有的年份。FIFO 只按选中的那一年计算。
  const availableYears = useMemo(() => {
    const fromMeta = (metaYears || []).map(Number).filter(Number.isFinite);
    if (fromMeta.length > 0) return [...new Set(fromMeta)].sort((a, b) => b - a);

    const years = new Set();
    allTxs.forEach(tx => {
      if (tx.date) years.add(parseInt(tx.date.substring(0, 4), 10));
    });
    const arr = Array.from(years).sort((a, b) => b - a);
    return arr.length > 0 ? arr : [new Date().getFullYear()];
  }, [metaYears, allTxs]);

  // 2. 当前激活年份（默认选中数据里最新的一年）
  const [activeYear, setActiveYear] = useState(availableYears[0] || new Date().getFullYear());

  // 兜底同步：如果数据刚加载进来，年份还没对齐，自动对齐
  useEffect(() => {
    if (availableYears.length > 0 && !availableYears.includes(activeYear)) {
      setActiveYear(availableYears[0]);
    }
  },[availableYears, activeYear]);

  // 选中的年份如果还没加载，按年拉取（同一 Promise 会复用）。
  // 等年份索引就绪后再拉，避免在启动瞬间把“今年”误加进索引。
  useEffect(() => {
    if (availableYears.length > 0 && availableYears.includes(activeYear)) {
      loadYear?.(String(activeYear));
    }
  }, [activeYear, availableYears, loadYear]);

  const [liveBudgets, setLiveBudgets] = useState({});
  const [loading, setLoading] = useState(() => !archive);

  // 封存副本：预算从 budgetsByYear 取（兼容旧版单年 budgets）
  const budgets = useMemo(() => (
    archive
      ? (archive.fifo?.budgetsByYear?.[String(activeYear)] ?? archive.fifo?.budgets ?? {})
      : liveBudgets
  ), [archive, activeYear, liveBudgets]);

  // 3. 只有“预算(Budget)”这个专属数据才需要去 Firebase 拉
  useEffect(() => {
    if (archive) return () => {};
    let isMounted = true;
    setLoading(true);
    FinanceDB.getFifoBudgets(activeYear).then(res => {
      if (!isMounted) return;
      setLiveBudgets(res || {});
      setLoading(false);
    }).catch(e => {
      console.error("加载预算失败", e);
      if (isMounted) setLoading(false);
    });
    return () => { isMounted = false; };
  }, [activeYear, archive]);

  // 4. 计算 52 周的数据排布
  const weeklyData = useMemo(() => {
    const w1 = isoW1Monday(activeYear);
    const weeks =[];
    
    // 过滤出当前年份的“支出”
    const currentYearTxs = allTxs.filter(tx => {
      if (tx.type !== 'expense') return false; 
      if (!tx.date) return false;
      return parseInt(tx.date.substring(0, 4), 10) === activeYear && tx.cat1 !== '其他' && !(tx.cat2 || '').includes('平账');
    });

    // 按周聚拢实际支出
    const txsByWeek = {};
    currentYearTxs.forEach(tx => {
      const txDate = new Date(tx.date);
      const diffTime = Math.abs(txDate - w1);
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const weekIndex = Math.floor(diffDays / 7);
      
      const wKey = `W${weekIndex + 1}`;
      if (!txsByWeek[wKey]) txsByWeek[wKey] = { totalCents: 0, list:[] };

      txsByWeek[wKey].list.push(tx);
      const amountCents = Math.round((parseFloat(tx.amount) || 0) * 100);
      txsByWeek[wKey].sAllCents = (txsByWeek[wKey].sAllCents || 0) + amountCents; // 新增：无差别记录这周所有的支出总和
      
      if (tx.pool !== 'bank') {
        txsByWeek[wKey].totalCents += amountCents;
      }
    });

    let i = 0;
    while (true) {
      const wStart = new Date(w1.getTime() + i * 7 * 864e5);
      // ISO 周定义：该周的星期四如果已经到了下一年，说明今年的周已经排完了
      const thursday = new Date(wStart.getTime() + 3 * 864e5);
      if (thursday.getFullYear() > activeYear) break;
      
      const wEnd = new Date(wStart.getTime() + 6 * 864e5);
      const wKey = `W${i + 1}`;
      
      const fmt = d => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
      
      weeks.push({
        w: wKey,
        startStr: wStart.toISOString().slice(0, 10),
        endStr: wEnd.toISOString().slice(0, 10),
        d: `${fmt(wStart)}–${fmt(wEnd)}`,
        month: wStart.getMonth(),
        b: budgets[wKey] ?? 0, 
        s: (txsByWeek[wKey]?.totalCents || 0) / 100,
        sAll: (txsByWeek[wKey]?.sAllCents || 0) / 100, 
        txs: txsByWeek[wKey]?.list ??[] 
      });
      i++;
    }
    return weeks;
  }, [activeYear, budgets, allTxs]);

  // 5. 更新预算并落库
  const handleBudgetChange = useCallback(async (weekKey, newValue) => {
    if (archive) return;
    const targetYear = activeYear; 
    const val = parseFloat(newValue) || 0;
    
    setLiveBudgets(prev => {
      const next = { ...prev, [weekKey]: val };
      FinanceDB.saveFifoBudgets(targetYear, next).catch(e => console.error('保存失败', e));
      return next;
    });
  }, [activeYear, archive]);

  // 6. 切换交易的记账池 (🪙/🏦)
  const toggleTransactionPool = useCallback(async (tx) => {
    // 字符串枚举：'bank' 代表不计入，'coin' 代表计入
    const newPool = tx.pool === 'bank' ? 'coin' : 'bank';
    
    // 乐观更新：推送到全局账单数组
    setData(prev => ({
      ...prev,
      txs: prev.txs.map(t => String(t.id) === String(tx.id) ? { ...t, pool: newPool } : t)
    }));

    if (archive) return;

    try {
      await setDoc(doc(db, 'transactions', String(tx.id)), { pool: newPool, updatedAt: new Date().toISOString() }, { merge: true });
    } catch (e) {
      console.error('切换记账池失败', e);
      if(showToast) showToast('网络错误，状态切换失败');
    }
  }, [setData, showToast, archive]);

  // 7. 抽屉内删除交易：同步更新外层
  const deleteTransaction = useCallback(async (id) => {
    const targetTx = allTxs.find(t => t.id === id);
    if (!targetTx) return;

    // 乐观更新：移出全局账单
    setData(prev => ({ ...prev, txs: prev.txs.filter(t => t.id !== id) }));
    
    // 乐观更新：全局账户余额恢复
    if (data?.acc?.length > 0) {
      updateData(prev => ({
        ...prev,
        acc: prev.acc.map(a => 
          String(a.id) === String(targetTx.accId) ? { ...a, bal: a.bal + targetTx.amount } : a
        )
      }));
    }

    if (archive) return;

    try {
      await deleteDoc(doc(db, 'transactions', id));
      if(showToast) showToast('已删除');
    } catch (e) {
      console.error('交易删除失败', e);
    }
  },[allTxs, data, setData, updateData, showToast, archive]);

  return {
    loading,
    activeYear,
    setActiveYear,
    availableYears,
    weeklyData,
    handleBudgetChange,
    deleteTransaction,
    toggleTransactionPool
  };
}