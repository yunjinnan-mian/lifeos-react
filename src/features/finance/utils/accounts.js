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
