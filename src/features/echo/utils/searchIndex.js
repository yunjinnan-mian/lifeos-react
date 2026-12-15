// 搜索文本缓存：按 turns 数组身份缓存每条的“小写正文”。
// 为什么用 WeakMap：turns 数组被替换（加载完成 / 图片增删 / 重新导入）时旧缓存自动释放，
// 不会随会话数增长而泄漏；查询时只做 includes，不再每次拼接字符串。
const haystackCache = new WeakMap();

/**
 * @param {Array} turns
 * @returns {string[]} 与 turns 下标一一对应的小写全文（messageText + thoughtText）
 */
export function getTurnHaystacks(turns) {
    if (!Array.isArray(turns)) return [];
    const cached = haystackCache.get(turns);
    if (cached) return cached;

    const haystacks = turns.map((turn) =>
        `${turn.messageText || ''} \n ${turn.thoughtText || ''}`.toLowerCase()
    );
    haystackCache.set(turns, haystacks);
    return haystacks;
}
