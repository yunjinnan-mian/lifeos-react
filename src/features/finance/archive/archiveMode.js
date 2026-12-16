// ============================================================
// Finance Pro — 归档运行模式
// ------------------------------------------------------------
// 单文件封存 HTML 里会内嵌一段 JSON（id=finance-archive-data）。
// 正常运行时页面上没有这个节点，本模块返回 null，行为与以前完全一致。
// 打开封存 HTML 时，React 入口据此跳过 BrowserRouter / Firebase 加载，
// 直接用内嵌数据渲染整个 Finance 工具（只读）。
// ============================================================

export const FINANCE_ARCHIVE_ELEMENT_ID = 'finance-archive-data';

let cached = null;
let hasRead = false;

/**
 * 读取并校验封存数据。只解析一次，后续走缓存。
 * @returns {null | {
 *   kind: 'finance-archive',
 *   schemaVersion: number,
 *   year: string,
 *   exportedAt: string,
 *   counts?: { transactions?: number },
 *   data: object,
 *   assets?: { accounts?: Array, snapshots?: Array },
 *   fifo?: { year?: number, budgets?: object },
 * }}
 */
export function getFinanceArchive() {
    if (hasRead) return cached;
    hasRead = true;

    if (typeof document === 'undefined') return cached;

    const el = document.getElementById(FINANCE_ARCHIVE_ELEMENT_ID);
    if (!el) return cached;

    try {
        const payload = JSON.parse(el.textContent || 'null');
        if (payload && payload.kind === 'finance-archive' && payload.data && Array.isArray(payload.data.txs)) {
            cached = payload;
        } else if (payload) {
            console.warn('[archive] 未知的封存数据格式，已忽略', payload?.kind);
        }
    } catch (e) {
        console.error('[archive] 封存数据解析失败', e);
    }

    return cached;
}

/** 当前页面是否是封存副本（只读） */
export const isFinanceArchive = () => Boolean(getFinanceArchive());
