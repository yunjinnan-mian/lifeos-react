// 独立 HTML 导出：把当前所有会话渲染成一份可离线双击打开的静态归档页。
//
// 与旧版的差异（必须重写，不能照搬）：
//   旧版是 document.documentElement.outerHTML 快照 + 注入 window.restoredSessions，
//   导出的其实是一份“完整应用副本”。React 版没有可快照的应用页，
//   因此这里改为：预渲染 Markdown → 静态 HTML + 一份极小的查看器脚本，
//   不依赖 CDN、不依赖 Firebase，离线可用。
import echoCss from '../echo.css?raw';
import { escapeHtml, renderMarkdown } from './markdown.js';
import { formatTime, sessionInfoText } from './format.js';

/** 阻断导入内容里的 <script> 片段，避免导出的归档页被注入脚本 */
function sanitizeRendered(html) {
    return String(html || '')
        .replace(/<script/gi, '&lt;script')
        .replace(/<\/script/gi, '&lt;/script');
}

function markdownHtml(text) {
    return sanitizeRendered(renderMarkdown(text));
}

function imageHtml(img) {
    const src = img.photoUrl || img.base64 || '';
    if (!src) return '';
    return `<div class="img-container"><img src="${escapeHtml(src)}" alt="附图" loading="lazy"></div>`;
}

function turnHtml(turn, index) {
    const role = turn.role === 'user' ? 'user' : 'model';
    const roleLabel = String(turn.role || 'model').toUpperCase();
    const ts = turn.timestamp
        ? `<span class="msg-timestamp">${escapeHtml(formatTime(turn.timestamp))}</span>`
        : '';

    const thought = turn.hasThought && turn.thoughtText
        ? `<div class="thought-panel">
            <div class="thought-header">
                <div class="thought-pill"><span class="thought-icon" style="display:flex;align-items:center"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2L14.5 9L22 12L14.5 15L12 22L9.5 15L2 12L9.5 9L12 2Z"/></svg></span> <span class="thought-title">Thoughts</span></div>
                <button class="trans-btn" type="button">Translate</button>
            </div>
            <div class="thought-body markdown-body">${markdownHtml(turn.thoughtText)}</div>
        </div>`
        : '';

    const message = turn.messageText
        ? `<div class="message-text markdown-body">${markdownHtml(turn.messageText)}</div>`
        : '';

    const images = (turn.images || []).map(imageHtml).join('');

    return `<div class="msg-wrapper ${role}" id="msg-${index}">
        <div class="role-label ${role === 'user' ? 'user' : ''}"><span class="role-label-left"><span>${escapeHtml(roleLabel)}</span>${ts}</span></div>
        <div class="message-bubble">${thought}${message}${images}</div>
    </div>`;
}

function systemInstructionHtml(session) {
    const modelPill = session.modelName
        ? `<span class="model-name-pill">${escapeHtml(session.modelName)}</span>`
        : '';
    return `<div class="system-instruction-wrapper">
        <div class="system-instruction-label">
            <span><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 15l-5-5 1.41-1.41L12 14.17l7.59-7.59L21 8l-9 9z"/></svg> System Instructions</span>${modelPill}
        </div>
        <textarea class="system-instruction-textarea" placeholder="System Prompt / Instructions">${escapeHtml(session.systemInstruction || '')}</textarea>
    </div>`;
}

function sessionSectionHtml(session, isActive) {
    const turns = (session.turns || []).filter(
        (t) => (t.messageText || '').trim() || (t.thoughtText || '').trim()
    );
    return `<section class="export-session" data-id="${escapeHtml(session.id)}"${isActive ? '' : ' hidden'}>
        ${systemInstructionHtml(session)}
        ${turns.map((turn, i) => turnHtml(turn, i)).join('')}
    </section>`;
}

function sidebarItemHtml(session, isActive, info) {
    return `<div class="file-item${isActive ? ' active' : ''}" data-target="${escapeHtml(session.id)}">
        <div class="sidebar-text-wrap">
            <div class="file-name">${escapeHtml(session.name)}</div>
            <div class="file-info">${escapeHtml(info)}</div>
        </div>
    </div>`;
}

/** 归档页里那段极小的查看器脚本（无外部依赖、无内联数据） */
function viewerScriptSource() {
    return [
        '(function () {',
        "  var root = document.getElementById('xRoot');",
        "  var chat = document.getElementById('xChat');",
        "  var titleEl = document.getElementById('xTitle');",
        "  var sidebar = document.getElementById('xSidebar');",
        "  var backdrop = document.getElementById('xBackdrop');",
        "  var themeBtn = document.getElementById('xTheme');",
        "  var fileItems = Array.prototype.slice.call(document.querySelectorAll('.file-list .file-item'));",
        "  var sections = Array.prototype.slice.call(document.querySelectorAll('.export-session'));",
        "  function openSidebar(open) { sidebar.classList.toggle('open', open); }",
        "  document.getElementById('xSidebarBtn').addEventListener('click', function () {",
        "    openSidebar(!sidebar.classList.contains('open'));",
        '  });',
        "  if (backdrop) backdrop.addEventListener('click', function () { openSidebar(false); });",
        '  fileItems.forEach(function (item) {',
        "    item.addEventListener('click', function () {",
        "      var id = item.getAttribute('data-target');",
        "      fileItems.forEach(function (i) { i.classList.remove('active'); });",
        "      item.classList.add('active');",
        "      sections.forEach(function (sec) { sec.hidden = sec.getAttribute('data-id') !== id; });",
        "      var nameEl = item.querySelector('.file-name');",
        "      titleEl.textContent = nameEl ? nameEl.textContent : 'Gemini Echo';",
        '      chat.scrollTop = 0;',
        '      if (window.innerWidth < 768) openSidebar(false);',
        '    });',
        '  });',
        "  document.addEventListener('click', function (e) {",
        "    var header = e.target.closest ? e.target.closest('.thought-header') : null;",
        '    if (!header) return;',
        "    if (e.target.closest('.trans-btn')) return;",
        '    var panel = header.parentElement;',
        "    if (panel) panel.classList.toggle('open');",
        '  });',
        "  Array.prototype.forEach.call(document.querySelectorAll('.trans-btn'), function (btn) {",
        "    btn.addEventListener('click', function (e) {",
        '      e.stopPropagation();',
        "      var panel = btn.closest('.thought-panel');",
        "      var body = panel ? panel.querySelector('.thought-body') : null;",
        "      var text = body ? (body.textContent || '') : '';",
        "      window.open('https://translate.google.com/?sl=auto&tl=zh-CN&text=' + encodeURIComponent(text.slice(0, 4000)), '_blank');",
        '    });',
        '  });',
        "  var lightbox = document.getElementById('xLightbox');",
        "  var lightboxImg = document.getElementById('xLightboxImg');",
        "  Array.prototype.forEach.call(document.querySelectorAll('.img-container img'), function (img) {",
        "    img.addEventListener('click', function () { lightboxImg.src = img.src; lightbox.classList.add('open'); });",
        '  });',
        "  lightbox.addEventListener('click', function () { lightbox.classList.remove('open'); lightboxImg.src = ''; });",
        "  lightboxImg.addEventListener('click', function (e) { e.stopPropagation(); });",
        "  document.getElementById('xUp').addEventListener('click', function () { chat.scrollTop = 0; });",
        "  document.getElementById('xDown').addEventListener('click', function () { chat.scrollTop = chat.scrollHeight; });",
        '  var dark = false;',
        "  try { dark = localStorage.getItem('theme') === 'dark'; } catch (e) {}",
        "  root.classList.toggle('echo-dark', dark);",
        "  themeBtn.addEventListener('click', function () {",
        "    var next = !root.classList.contains('echo-dark');",
        "    root.classList.toggle('echo-dark', next);",
        "    try { localStorage.setItem('theme', next ? 'dark' : 'light'); } catch (e) {}",
        '  });',
        "  document.addEventListener('keydown', function (e) {",
        "    if (e.key === 'Escape') { lightbox.classList.remove('open'); lightboxImg.src = ''; }",
        '  });',
        '})();',
    ].join('\n');
}

/**
 * 生成整份离线归档 HTML。
 * @param {{ sessions: Array, currentSessionId?: string|null }} params
 * @returns {string}
 */
export function buildStandaloneHtml({ sessions, currentSessionId }) {
    const all = sessions || [];
    const activeId =
        currentSessionId && all.some((s) => s.id === currentSessionId)
            ? currentSessionId
            : all[0]?.id || '';
    const activeName = all.find((s) => s.id === activeId)?.name || 'Gemini Echo';

    const items = all.map((s) => sidebarItemHtml(s, s.id === activeId, sessionInfoText(s))).join('');
    const sections = all.map((s) => sessionSectionHtml(s, s.id === activeId)).join('');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>${escapeHtml(activeName)} — Gemini Echo 归档</title>
<style>
html, body { margin: 0; height: 100%; }
body { background: #F2F2F7; }
${echoCss}
.echo-root .export-session[hidden] { display: none; }
</style>
</head>
<body>
<div class="echo-root" id="xRoot">
    <div class="header">
        <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
            <button class="btn" id="xSidebarBtn" title="会话列表">
                <svg viewBox="0 0 24 24"><path d="M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z"/></svg>
            </button>
            <h3 id="xTitle">${escapeHtml(activeName)}</h3>
        </div>
        <div class="controls">
            <button class="btn" id="xUp" title="回到顶部">
                <svg viewBox="0 0 24 24"><path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z"/></svg>
            </button>
            <button class="btn" id="xDown" title="跳到底部">
                <svg viewBox="0 0 24 24"><path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z"/></svg>
            </button>
            <div class="sync-badge ok"><div class="sync-dot"></div><span>离线归档</span></div>
            <button class="btn" id="xTheme" title="切换模式">◐</button>
        </div>
    </div>
    <div class="main-wrapper">
        <div class="sidebar-overlay" id="xSidebar">
            <div class="sidebar-header"><span>会话列表</span><span>${all.length} 个</span></div>
            <div class="file-list">${items}</div>
        </div>
        <div class="sidebar-backdrop" id="xBackdrop"></div>
        <div class="content-column">
            <div class="chat-container" id="xChat">${sections}</div>
        </div>
    </div>
    <div class="lightbox-overlay" id="xLightbox">
        <button class="lightbox-close" type="button">✕</button>
        <img id="xLightboxImg" alt="预览">
    </div>
</div>
<script>
${viewerScriptSource()}
</script>
</body>
</html>`;
}
