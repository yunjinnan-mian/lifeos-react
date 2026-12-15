// ============================================================
// Finance Pro — 颜色可读性工具
// ------------------------------------------------------------
// 分类色是数据语义（用户可在设置里改），不能直接替换成主题色。
// 但当它被拿来做“文字色”时，浅色（如 #FECA57）在纸面底色上
// 对比度不足、需要努力辨认。这里保持色相不变，按需往暖深色
// 方向调和，直到达到给定对比度；填充色（柱、圆点）仍用原色。
// ============================================================

// 调和锚点：暖深棕，避免往纯黑调导致颜色发灰
const DARK_ANCHOR = '#2C1A0E';

function parseHex(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
    };
}

function toHex({ r, g, b }) {
    const ch = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
    return `#${ch(r)}${ch(g)}${ch(b)}`;
}

function channel(n) {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance({ r, g, b }) {
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a, b) {
    const la = luminance(a);
    const lb = luminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
}

function mix(a, b, t) {
    return {
        r: a.r + (b.r - a.r) * t,
        g: a.g + (b.g - a.g) * t,
        b: a.b + (b.b - a.b) * t,
    };
}

/**
 * 返回一个在 bg 背景上达到 minRatio 对比度的同色相文字色。
 * 达标时原样返回；不达标时逐步向暖深色调和（最多 80%）。
 */
export function readableTextColor(hex, bg = '#FFFDF6', minRatio = 4.5) {
    const fg = parseHex(hex);
    const background = parseHex(bg) || parseHex('#FFFDF6');
    if (!fg || !background) return hex;
    if (contrastRatio(fg, background) >= minRatio) return toHex(fg);

    const anchor = parseHex(DARK_ANCHOR);
    let result = fg;
    for (let t = 0.08; t <= 0.8001; t += 0.08) {
        result = mix(fg, anchor, t);
        if (contrastRatio(result, background) >= minRatio) break;
    }
    return toHex(result);
}

/**
 * 把颜色往暖中性色调和：降低饱和度、保留色相与辨识度。
 * 用于图表填充 / 进度条：分类色仍是数据语义，但不再跳出纸面色板。
 */
export function muteColor(hex, amount = 0.12, tone = '#8B7355') {
    const fg = parseHex(hex);
    const anchor = parseHex(tone);
    if (!fg || !anchor) return hex;
    const t = Math.min(0.6, Math.max(0, amount));
    return toHex(mix(fg, anchor, t));
}
