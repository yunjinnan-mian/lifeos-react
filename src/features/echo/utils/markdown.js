// Markdown 渲染 + 搜索高亮（React 版把原本的 DOM 打标改成了两档：
//   highlightHtml  — 在“脱离 React 管理的 HTML 字符串”里包 <mark>，安全且不破坏 React 树；
//   highlightParts — 给全局搜索结果摘要用，直接返回可映射为 JSX 的片段。
import { marked } from 'marked';

/** 纯文本转义 */
export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Markdown → HTML。
 * marked 现在走 npm 依赖（锁版本），不再依赖 CDN；
 * 渲染异常时退化为纯文本 + <br>。
 */
export function renderMarkdown(text) {
    const src = text ?? '';
    try {
        return marked.parse(src, { breaks: true, gfm: true });
    } catch {
        return escapeHtml(src).replace(/\n/g, '<br>');
    }
}

/** 构造大小写不敏感的搜索正则；空查询返回 null */
export function buildSearchRegex(query) {
    const q = (query ?? '').trim();
    if (!q) return null;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(${escaped})`, 'gi');
}

/**
 * 在已渲染的 Markdown HTML 字符串中包 <mark>。
 * 用 detached <template> 解析，绝不触碰 React 管理的真实 DOM。
 */
export function highlightHtml(html, query) {
    const re = buildSearchRegex(query);
    if (!re) return html;
    if (typeof document === 'undefined') return html;

    const q = query.trim().toLowerCase();
    const tpl = document.createElement('template');
    tpl.innerHTML = html;

    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const tag = node.parentElement ? node.parentElement.tagName : '';
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'SVG' || tag === 'MARK') {
                return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
        },
    });

    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
        if (node.nodeValue && node.nodeValue.toLowerCase().includes(q)) nodes.push(node);
    }

    nodes.forEach((textNode) => {
        const frag = document.createDocumentFragment();
        textNode.nodeValue.split(re).forEach((part, i) => {
            if (!part) return;
            if (i % 2 === 1) {
                const mark = document.createElement('mark');
                mark.textContent = part;
                frag.appendChild(mark);
            } else {
                frag.appendChild(document.createTextNode(part));
            }
        });
        textNode.parentNode.replaceChild(frag, textNode);
    });

    return tpl.innerHTML;
}

/**
 * 纯文本片段切分，返回 [{ text, match }]，供 JSX 渲染 <mark>。
 * split 的捕获组保证奇数下标是命中项。
 */
export function highlightParts(text, query) {
    const src = String(text ?? '');
    const re = buildSearchRegex(query);
    if (!re) return [{ text: src, match: false }];
    return src
        .split(re)
        .map((part, i) => ({ text: part, match: i % 2 === 1 }))
        .filter((p) => p.text !== '');
}
