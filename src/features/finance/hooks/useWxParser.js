// ============================================================
// Finance Pro — useWxParser
// 微信 / 支付宝账单解析 + 清洗台状态管理
// ============================================================

import { useState, useCallback } from 'react';
import * as XLSX from 'xlsx';

// ── CSV 原始行解析 ─────────────────────────────────────────
function parseCsvLine(line) {
    const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    return cols.map(c => c.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
}

// ── 交易时间解析 / 排序 ────────────────────────────────────
// 兼容 "2024-01-05 12:30:00"、"2024/1/5 12:30"、"2024年1月5日" 等格式；
// 无法解析的日期返回 Infinity，排序时统一排到最后。
function parseBillTime(dateStr) {
    const s = String(dateStr || '').trim();
    const d = s.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
    if (!d) return Number.POSITIVE_INFINITY;
    const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    return new Date(
        Number(d[1]), Number(d[2]) - 1, Number(d[3]),
        t ? Number(t[1]) : 0,
        t ? Number(t[2]) : 0,
        t ? Number(t[3] || 0) : 0,
    ).getTime();
}

// 按交易时间正序（早 → 晚）排序；同一时间保持原有先后顺序。
export function sortBillsByTime(bills) {
    return bills
        .map((bill, idx) => ({ bill, idx, time: parseBillTime(bill.date) }))
        .sort((a, b) => (a.time - b.time) || (a.idx - b.idx))
        .map(item => item.bill);
}

// ── 微信账单行处理 ─────────────────────────────────────────
// 交易未成功 / 已关闭的状态直接跳过；其余状态都保留，
// 避免像「已到账」「已转入零钱通」「已退款(¥x)」这类正常记录被漏掉。
const WECHAT_FAILED_STATUS = [
    '支付失败', '交易关闭', '已关闭', '已取消', '已撤销', '已过期', '已失效',
    '对方已退还', '待付款', '等待付款',
];

// 解析「支出」行状态里的退款信息：
//   "已全额退款"     → 整笔退回（full）
//   "已退款(¥0.08)"  → 部分退款，返回退款金额
function parseWechatRefund(status) {
    const s = String(status || '');
    if (s.includes('已全额退款')) return { full: true, refunded: 0 };
    const m = s.match(/已退款[（(]\s*[¥￥]?\s*([\d.]+)\s*[)）]/);
    if (m) return { full: false, refunded: parseFloat(m[1]) || 0 };
    if (s.includes('已退款')) return { full: true, refunded: 0 };
    return null;
}

// 退款行与支出行是否同一商户（宽松匹配：拼多多 ↔ 拼多多平台商户）
function isSameMerchant(a, b) {
    const ca = String(a.counterparty || '').trim();
    const cb = String(b.counterparty || '').trim();
    if (!ca || !cb) return false;
    return ca === cb || ca.includes(cb) || cb.includes(ca);
}

export function processWeChatRows(rows) {
    // 第一遍：收集所有有效行
    const parsed = [];
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length < 5) continue;
        let date = String(row[0]).trim().replace(/\/|年|月/g, '-').replace('日', '');
        if (!date || date.length < 8) continue;
        const typeStr = String(row[1]), counterparty = String(row[2]);
        const item = String(row[3]), dir = String(row[4]);
        const amtStr = String(row[5]).replace(/[¥￥,]/g, '');
        const amt = parseFloat(amtStr);
        const method = String(row[6]), status = String(row[7]);
        const wxId = String(row[8]), remark = String(row[10] || '');
        if (isNaN(amt)) continue;
        if (WECHAT_FAILED_STATUS.some(s => status.includes(s))) continue;
        const isContra = dir === '收入' && (typeStr.includes('退款') || remark.includes('退款') || item.includes('退款') || status.includes('退款'));
        parsed.push({ rawDate: date, typeStr, counterparty, item, dir, amt, method, status, wxId, remark, isContra, source: 'wechat' });
    }

    // 第二遍：处理退款
    // - 支出行被全额退款 → 整笔不显示（与退款行互相抵消）
    // - 支出行被部分退款 → 显示净支出（原金额 - 退款金额）
    // - 退款行已被支出行的退款状态抵消 → 不再单独显示
    const refundedExpenses = parsed
        .filter(b => b.dir === '支出')
        .map(b => ({ bill: b, info: parseWechatRefund(b.status) }))
        .filter(x => x.info);

    const bills = [];
    let skippedRefund = 0;

    parsed.forEach(b => {
        if (b.dir === '支出') {
            const info = parseWechatRefund(b.status);
            if (!info) { bills.push(b); return; }
            if (info.full) { skippedRefund++; return; }
            const net = parseFloat((b.amt - info.refunded).toFixed(2));
            if (net > 0.005) bills.push({ ...b, amt: net });
            else skippedRefund++;
            return;
        }

        if (b.isContra) {
            const absorbed = refundedExpenses.some(({ bill, info }) =>
                isSameMerchant(bill, b) &&
                (info.full
                    ? Math.abs(bill.amt - b.amt) < 0.01
                    : Math.abs(info.refunded - b.amt) < 0.01)
            );
            if (absorbed) { skippedRefund++; return; }
        }
        bills.push(b);
    });

    return { bills, skippedRefund };
}

// ── 支付宝账单行处理 ───────────────────────────────────────
function processAlipayRows(rows) {
    const bills = [];
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length < 5) continue;
        const firstCol = String(row[0]);
        if (!firstCol || firstCol.startsWith('----------------') || (firstCol.includes('共') && firstCol.includes('笔'))) continue;
        const status = String(row[8] || '').trim();
        if (status === '交易关闭') continue;
        const date = firstCol.replace(/\//g, '-');
        if (!date.match(/\d{4}-\d{1,2}-\d{1,2}/)) continue;
        const typeStr = String(row[1]), counterparty = String(row[2]), item = String(row[4]);
        const dir = String(row[5] || '').trim();
        const amt = parseFloat(String(row[6]).replace(/[¥￥,]/g, ''));
        const method = String(row[7]), orderId = String(row[9] || '').trim(), remark = String(row[11] || '').trim();
        if (dir === '不计收支') continue;
        const isContra = dir === '收入' && (remark.includes('退款') || item.includes('退款') || typeStr.includes('退款'));
        if (!isNaN(amt)) bills.push({ rawDate: date, typeStr, counterparty, item, dir, amt, method, wxId: orderId, remark, isContra, source: 'alipay' });
    }
    return bills;
}

// ── 账户间转账关键词 ──────────────────────────────────────
const TRANSFER_PATTERNS = [
    '转入零钱', '提现', '信用卡还款', '充值',
    '转入余额宝', '余额宝转出', '转入余额',
    '零钱通转入', '零钱通转出', '零钱提现',
    '购买理财', '赎回理财', '基金转入', '基金转出',
];

function isTransferBill(b) {
    if (!b) return false;
    const combined =
        (b.typeStr || '') + ' ' +
        (b.item || '') + ' ' +
        (b.counterparty || '') + ' ' +
        (b.remark || '');
    return TRANSFER_PATTERNS.some(p => combined.includes(p));
}

// ── 识别账单格式 + 解析 ────────────────────────────────────
export function parseRawData(rawData, type, acc, existingTxs, rules, parsedBills) {
    let allRows = [];
    if (type === 'csv') {
        const lines = rawData.split('\n');
        allRows = lines.map(line => line.trim() ? parseCsvLine(line) : []);
    } else {
        allRows = rawData;
    }

    let headerIndex = -1, source = 'unknown';
    for (let i = 0; i < Math.min(allRows.length, 100); i++) {
        const row = allRows[i].map(x => String(x).trim());
        if (row.includes('交易时间') && (row.includes('交易类型') || row.includes('金额(元)'))) { headerIndex = i; source = 'wechat'; break; }
        if (row.includes('交易时间') && (row.includes('交易分类') || row.includes('商品说明') || row.includes('商家订单号'))) { headerIndex = i; source = 'alipay'; break; }
    }
    if (headerIndex === -1) return { error: '无法识别账单格式：未找到"交易时间"列' };

    const dataRows = allRows.slice(headerIndex + 1);
    const parsed = source === 'wechat'
        ? processWeChatRows(dataRows)
        : { bills: processAlipayRows(dataRows), skippedRefund: 0 };

    console.log('[parse] 来源:', source, '| 数据行:', dataRows.length,
        '| 退款处理后:', parsed.bills.length, '| 退款抵消:', parsed.skippedRefund);

    const result = normalizeBills(parsed.bills, acc, existingTxs, rules, parsedBills, parsed.skippedRefund);
    return { ...result, rawCount: dataRows.length, parsedCount: parsed.bills.length };
}

// ── 标准化 + 去重 ──────────────────────────────────────────
export function normalizeBills(rawBills, acc, existingTxs, rules, parsedBills, skippedRefund = 0) {
    const newBills = [];
    let addedCount = 0, skippedTransfer = 0, skippedDuplicate = 0;
    const duplicateSamples = [];

    rawBills.forEach(b => {
        // 已在 DB 里（含合并交易携带的 wxIds）
        const isExistInDb = b.wxId && existingTxs.some(t => {
            if (t.wxId === b.wxId) return true;
            if (t.wxIds?.includes(b.wxId)) return true;
            return false;
        });
        if (isExistInDb) {
            skippedDuplicate++;
            if (duplicateSamples.length < 10) duplicateSamples.push({ date: b.rawDate, desc: b.counterparty, amount: b.amt, wxId: b.wxId });
            return;
        }
        if (!b.wxId) {
            const dbMatch = existingTxs.some(t => t.date === b.rawDate && Math.abs(t.amount - b.amt) < 0.01 && t.desc?.includes(b.item));
            if (dbMatch) {
                skippedDuplicate++;
                if (duplicateSamples.length < 10) duplicateSamples.push({ date: b.rawDate, desc: b.counterparty, amount: b.amt, wxId: '(无单号)' });
                return;
            }
        }
        // 已在临时池里（含合并交易携带的 wxIds）
        const isExistInPool = b.wxId && parsedBills.some(t => t.wxId === b.wxId || t.wxIds?.includes(b.wxId));
        if (isExistInPool) {
            skippedDuplicate++;
            if (duplicateSamples.length < 10) duplicateSamples.push({ date: b.rawDate, desc: b.counterparty, amount: b.amt, wxId: b.wxId });
            return;
        }

        // 跳过账户间转账（信用卡还款、提现、充值等）
        if (isTransferBill(b)) {
            skippedTransfer++;
            return;
        }

        // 组合 desc
        let desc = b.counterparty;
        if (b.source === 'wechat') {
            if (['微信支付', '/'].includes(desc) || desc.includes('美团')) desc = b.item || b.typeStr;
        } else {
            desc = (b.item && b.item !== '/') ? b.item : b.counterparty;
        }
        if (b.remark && b.remark !== '/' && !desc.includes(b.remark)) desc += ` ${b.remark}`;

        // 模式判断
        let finalType = '', cat = '';
        if (b.isContra) {
            finalType = 'expense';
        } else {
            finalType = b.dir === '收入' ? 'income' : 'expense';
            // 规则匹配
            for (const k in rules) {
                if (desc.includes(k) || b.counterparty.includes(k) || b.item.includes(k)) { cat = rules[k]; break; }
            }
            if (!cat && b.source === 'alipay' && b.typeStr && rules[b.typeStr]) cat = rules[b.typeStr];
        }

        newBills.push({
            id: Date.now() + Math.random(),
            date: b.rawDate,
            desc: b.isContra ? `[退款] ${desc}` : desc,
            type: b.typeStr,
            dir: b.dir,
            amount: b.isContra ? -Math.abs(b.amt) : b.amt,
            cat,
            isIgnored: false,
            wxId: b.wxId,
            realType: finalType,
            method: b.method,
            source: b.source,
        });
        addedCount++;
    });

    if (duplicateSamples.length > 0) {
        console.log('[dedupe] 已入账/已在清洗池，跳过', skippedDuplicate, '笔，示例:', duplicateSamples);
    }

    return { newBills, addedCount, skippedTransfer, skippedRefund, skippedDuplicate };
}

// ════════════════════════════════════════════════════════════
export function useWxParser() {
    const [parsedBills, setParsedBills] = useState([]);
    const [showCleanZone, setShowCleanZone] = useState(false);
    // 最近一次导入的“漏斗”统计：读取多少行 → 有效多少笔 → 各环节跳过多少 → 新增多少
    const [lastImport, setLastImport] = useState(null);

    // ── 读取文件（入口）──────────────────────────────────
    const handleFile = useCallback((file, { acc, txs, rules, pool = [] }) => {
        if (!file) return Promise.resolve({ error: '无文件' });

        return new Promise((resolve) => {
            const isAlipay = file.name.toLowerCase().includes('alipay') || file.name.includes('支付宝');

            if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
                const reader = new FileReader();
                reader.readAsArrayBuffer(file);
                reader.onload = (ev) => {
                    try {
                        const workbook = XLSX.read(ev.target.result, { type: 'array' });
                        console.log('[1] sheets:', workbook.SheetNames);

                        // 遍历所有 sheet：账单可能不在第一个 sheet，或按月份拆成多个 sheet。
                        // 每个 sheet 解析后把已收集的条目当作临时池，跨 sheet 也能去重。
                        const combined = {
                            newBills: [], addedCount: 0,
                            skippedTransfer: 0, skippedRefund: 0, skippedDuplicate: 0,
                        };
                        let recognized = 0;

                        workbook.SheetNames.forEach(name => {
                            const sheet = workbook.Sheets[name];
                            if (!sheet) return;
                            const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
                            if (!rows || rows.length === 0) return;
                            const result = parseRawData(
                                rows, 'excel', acc, txs, rules,
                                [...pool, ...combined.newBills],
                            );
                            if (result.error) return;
                            recognized++;
                            combined.newBills.push(...result.newBills);
                            combined.addedCount += result.addedCount;
                            combined.skippedTransfer += result.skippedTransfer;
                            combined.skippedRefund += result.skippedRefund;
                            combined.skippedDuplicate += result.skippedDuplicate;
                        });

                        if (recognized === 0) {
                            resolve({ error: '无法识别账单格式：未找到"交易时间"列' });
                            return;
                        }
                        console.log('[2] result:', combined);
                        resolve(combined);
                    } catch (e) {
                        console.error('[CATCH]', e);
                        resolve({ error: 'Excel 文件读取失败' });
                    }
                };
                return;
            }

            const reader = new FileReader();
            reader.readAsText(file, 'UTF-8');
            reader.onload = (ev) => {
                const content = ev.target.result;
                if (isAlipay && !content.includes('交易')) {
                    const retryReader = new FileReader();
                    retryReader.readAsText(file, 'GBK');
                    retryReader.onload = (ev2) => resolve(parseRawData(ev2.target.result, 'csv', acc, txs, rules, pool));
                    return;
                }
                resolve(parseRawData(content, 'csv', acc, txs, rules, pool));
            };
        });
    }, []);

    // ── 处理解析结果，合并到 parsedBills ─────────────────
    const applyParsed = useCallback(({ newBills, addedCount, skippedTransfer, skippedRefund, skippedDuplicate, rawCount, parsedCount, error }, currentParsed = []) => {
        if (error) return { ok: false, msg: error };
        setLastImport({
            rawCount: rawCount ?? 0,
            parsedCount: parsedCount ?? (newBills?.length || 0),
            addedCount: addedCount || 0,
            skippedDuplicate: skippedDuplicate || 0,
            skippedTransfer: skippedTransfer || 0,
            skippedRefund: skippedRefund || 0,
        });
        // 多个文件导入时统一按交易时间正序混排，而不是按文件先后分段
        const merged = sortBillsByTime([...currentParsed, ...newBills]);
        if (merged.length > 0) {
            setParsedBills(merged);
            setShowCleanZone(true);
            let msg = addedCount > 0 ? `已添加 ${addedCount} 笔新记录` : '文件已读取 (未发现新记录)';
            if (skippedDuplicate > 0) msg += `, 已跳过 ${skippedDuplicate} 笔已入账记录`;
            if (skippedTransfer > 0) msg += `, 已跳过 ${skippedTransfer} 笔账户间转账`;
            if (skippedRefund > 0) msg += `, 已抵消 ${skippedRefund} 笔退款`;
            return { ok: true, msg };
        }
        const notes = [];
        if (skippedDuplicate > 0) notes.push(`${skippedDuplicate} 笔已入账记录`);
        if (skippedTransfer > 0) notes.push(`${skippedTransfer} 笔账户间转账`);
        if (skippedRefund > 0) notes.push(`${skippedRefund} 笔退款`);
        if (notes.length > 0) {
            return { ok: false, msg: `已自动跳过/抵消 ${notes.join('、')}（无需入账），无其他记录` };
        }
        return { ok: false, msg: '没有记录可显示' };
    }, []);

    // ── 行操作 ────────────────────────────────────────────
    const toggleRow = useCallback((idx, checked) => {
        setParsedBills(prev => prev.map((b, i) => i === idx ? { ...b, isIgnored: !checked } : b));
    }, []);

    const toggleAll = useCallback((checked) => {
        setParsedBills(prev => prev.map(b => ({ ...b, isIgnored: !checked })));
    }, []);

    const updateRow = useCallback((idx, patch) => {
        setParsedBills(prev => prev.map((b, i) => i === idx ? { ...b, ...patch, isIgnored: false } : b));
    }, []);

    const switchRowType = useCallback((idx) => {
        setParsedBills(prev => prev.map((b, i) => {
            if (i !== idx) return b;
            const newType = b.realType === 'income' ? 'expense' : 'income';
            return { ...b, realType: newType, dir: newType === 'income' ? '收入' : '支出', cat: '' };
        }));
    }, []);

    const mergeSelected = useCallback((newDesc) => {
        setParsedBills(prev => {
            const selected = prev.filter(b => !b.isIgnored);
            if (selected.length < 2) return prev;
            let netAmount = 0;
            selected.forEach(b => {
                if (b.realType === 'income') netAmount += b.amount;
                else netAmount -= b.amount;
            });
            const selectedIds = new Set(selected.map(b => b.id));
            const remaining = prev.filter(b => !selectedIds.has(b.id));
            // 合并行取所选条目中最早的时间，并保持整体按时间排序
            const earliest = selected.reduce(
                (min, b) => (parseBillTime(b.date) < parseBillTime(min.date) ? b : min),
                selected[0],
            );
            const merged = {
                id: Date.now(), date: earliest.date, desc: newDesc,
                amount: parseFloat(Math.abs(netAmount).toFixed(2)),
                type: 'merged', dir: netAmount >= 0 ? '收入' : '支出',
                realType: netAmount >= 0 ? 'income' : 'expense',
                isIgnored: false, source: 'merged', cat: '',
                wxIds: selected.flatMap(b => b.wxId ? [b.wxId] : []),
            };
            return sortBillsByTime([merged, ...remaining]);
        });
    }, []);

    const cancelCleaning = useCallback(() => {
        setParsedBills([]);
        setShowCleanZone(false);
        setLastImport(null);
    }, []);

    const removeImported = useCallback((importedIds) => {
        setParsedBills(prev => {
            const remaining = prev.filter(b => !importedIds.has(String(b.id)));
            if (remaining.length === 0) setShowCleanZone(false);
            return remaining;
        });
    }, []);

    // ── 汇总统计 ──────────────────────────────────────────
    const getSummary = useCallback((bills) => {
        let totalInc = 0, totalExp = 0, count = 0, readyCount = 0;
        bills.forEach(b => {
            if (b.isIgnored) return;
            count++;
            if (b.cat && b.amount > 0) readyCount++;
            if (b.realType === 'income') totalInc += b.amount;
            else totalExp += b.amount;
        });
        return { totalInc, totalExp, count, readyCount };
    }, []);

    return {
        parsedBills, setParsedBills,
        showCleanZone, setShowCleanZone,
        lastImport,
        handleFile, applyParsed,
        toggleRow, toggleAll, updateRow, switchRowType,
        mergeSelected, cancelCleaning, removeImported,
        getSummary,
    };
}