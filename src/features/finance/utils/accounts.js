// ============================================================
// Finance Pro — 账户口径
// ------------------------------------------------------------
// 用户不区分账户、也不记录账户之间的转账，所以只保留两个桶：
//   支出账户 —— 所有支出
//   收入账户 —— 所有收入
// 旧数据里的多个账户会归并成这两个（余额总和并入支出账户，
// 避免导出/净资产统计里凭空少一块）。
// ============================================================

export const EXPENSE_ACCOUNT_NAME = '支出账户';
export const INCOME_ACCOUNT_NAME = '收入账户';
export const EXPENSE_ACCOUNT_ID = 'acc_expense';
export const INCOME_ACCOUNT_ID = 'acc_income';

/** 按收支类型取对应账户（找不到就回落第一个） */
export function getTypeAccount(acc, type) {
    const list = Array.isArray(acc) ? acc : [];
    const name = type === 'income' ? INCOME_ACCOUNT_NAME : EXPENSE_ACCOUNT_NAME;
    return list.find(a => a.name === name) || list[0] || null;
}

/**
 * 归并成两个账户（幂等）：
 * 两个账户都已存在时原样返回；否则把旧账户余额总和并入支出账户。
 */
export function normalizeAccounts(acc) {
    const list = Array.isArray(acc) ? acc : [];
    const exp = list.find(a => a.name === EXPENSE_ACCOUNT_NAME);
    const inc = list.find(a => a.name === INCOME_ACCOUNT_NAME);
    const total = list.reduce((s, a) => s + (Number(a.bal) || 0), 0);

    return [
        {
            id: exp?.id ?? EXPENSE_ACCOUNT_ID,
            name: EXPENSE_ACCOUNT_NAME,
            bal: exp ? (Number(exp.bal) || 0) : total,
        },
        {
            id: inc?.id ?? INCOME_ACCOUNT_ID,
            name: INCOME_ACCOUNT_NAME,
            bal: inc ? (Number(inc.bal) || 0) : 0,
        },
    ];
}

/**
 * 应用/回滚一笔流水对账户桶的影响（sign = +1 应用，-1 回滚）。
 * 编辑流水时先回滚旧交易、再应用新交易，类型变化（支出↔收入）
 * 才能把余额从旧桶正确迁到新桶；删除则用 -1 回滚。
 *
 * 只处理两个桶账户：收入进收入账户，支出进支出账户；
 * 转账在 from/to 两个账户之间移动；平账按 diffDir 判断方向。
 */
export function applyTxImpact(acc, tx, sign = 1) {
    const list = Array.isArray(acc) ? acc : [];
    const amount = Number(tx?.amount) || 0;
    if (!amount || !tx?.type) return list;

    const deltas = new Map();
    const add = (id, delta) => {
        if (id === undefined || id === null || id === '') return;
        const key = String(id);
        deltas.set(key, (deltas.get(key) || 0) + delta);
    };

    switch (tx.type) {
        case 'income': {
            const target = tx.accId && tx.accId !== 'auto'
                ? tx.accId
                : getTypeAccount(list, 'income')?.id;
            add(target, sign * amount);
            break;
        }
        case 'expense': {
            const target = tx.accId && tx.accId !== 'auto'
                ? tx.accId
                : getTypeAccount(list, 'expense')?.id;
            add(target, -sign * amount);
            break;
        }
        case 'transfer': {
            add(tx.accId, -sign * amount);
            add(tx.toAccId, sign * amount);
            break;
        }
        case 'adjust': {
            const isInc = tx.diffDir === 'inc' || tx.cat2 === '平账收入';
            const target = tx.accId && tx.accId !== 'auto'
                ? tx.accId
                : getTypeAccount(list, isInc ? 'income' : 'expense')?.id;
            add(target, sign * (isInc ? amount : -amount));
            break;
        }
        default:
            break;
    }

    if (deltas.size === 0) return list;
    return list.map(a => {
        const delta = deltas.get(String(a.id));
        return delta ? { ...a, bal: (Number(a.bal) || 0) + delta } : a;
    });
}
