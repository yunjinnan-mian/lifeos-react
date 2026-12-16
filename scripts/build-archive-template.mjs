// ============================================================
// 生成「单文件封存模板」：把整包 JS / CSS / Tailwind / 图标内联进一个 HTML
// 产物：public/finance-archive-template.html
// 用法：npm run build:archive-template（npm run build 前自动执行）
// ============================================================

import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, '.archive-build');
const publicDir = path.join(root, 'public');
const outputFile = path.join(publicDir, 'finance-archive-template.html');
const DATA_MARKER = '/*__FINANCE_ARCHIVE_DATA__*/null';

async function fetchText(url, timeout = 20000) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.text();
}

function mimeOf(url) {
    const ext = url.split('?')[0].split('.').pop().toLowerCase();
    if (ext === 'woff2') return 'font/woff2';
    if (ext === 'woff') return 'font/woff';
    if (ext === 'ttf') return 'font/ttf';
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'png') return 'image/png';
    return 'application/octet-stream';
}

function escapeInlineJs(code) {
    // 内联脚本运行在 HTML <script> 里：这些序列会被 HTML 解析器当成标记，
    // 用等价的 JS 十六进制转义（\x3C = "<"）替换，语义不变。
    return code
        .replace(/<!--/g, '\\x3C!--')
        .replace(/<script/gi, '\\x3Cscript')
        .replace(/<\/script/gi, '\\x3C/script');
}

/** 把 CSS 里的 url(...) 资源抓成 data URI，离线也能显示图标 */
async function inlineCssAssets(css, baseUrl) {
    const urls = [...css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)].map(m => m[2]);
    // 只内联 woff2：现代浏览器都支持；eot/ttf/svg 留在外链，避免模板无谓膨胀
    const unique = [...new Set(urls)].filter(
        u => !u.startsWith('data:') && /\.woff2(\?|$)/i.test(u)
    );
    const map = new Map();

    await Promise.all(unique.map(async (u) => {
        try {
            const abs = new URL(u, baseUrl).href;
            const res = await fetch(abs);
            if (!res.ok) return;
            const buf = Buffer.from(await res.arrayBuffer());
            map.set(u, `data:${mimeOf(abs)};base64,${buf.toString('base64')}`);
        } catch { /* 单个资源失败就保持外链 */ }
    }));

    if (map.size === 0) return css;
    return css.replace(/url\((['"]?)([^'")]+)\1\)/g, (whole, q, u) => {
        const data = map.get(u);
        return data ? `url("${data}")` : whole;
    });
}

async function main() {
    await rm(buildDir, { recursive: true, force: true });

    await build({
        root,
        configFile: false,
        publicDir: false,
        plugins: [react()],
        logLevel: 'warn',
        build: {
            outDir: buildDir,
            emptyOutDir: true,
            cssCodeSplit: false,
            sourcemap: false,
            target: 'es2020',
            rollupOptions: {
                input: path.join(root, 'index.html'),
                output: {
                    inlineDynamicImports: true,
                    entryFileNames: 'app.js',
                    assetFileNames: 'app.[ext]',
                },
            },
        },
    });

    const assets = await readdir(buildDir);
    const cssFile = assets.find(f => f.endsWith('.css'));
    let html = await readFile(path.join(buildDir, 'index.html'), 'utf8');
    const js = await readFile(path.join(buildDir, 'app.js'), 'utf8');
    const css = cssFile ? await readFile(path.join(buildDir, cssFile), 'utf8') : '';

    // 1) 应用脚本与样式内联
    //    脚本必须放到 </body> 前：封存页是 file:// 打开的，避免脚本早于 #root 解析。
    const inlineJs = escapeInlineJs(js);
    html = html.replace(
        /<script\b[^>]*\bsrc="[^"]*app\.js"[^>]*><\/script>/i,
        ''
    );
    html = html.replace(
        /<link\b[^>]*rel="stylesheet"[^>]*href="[^"]*app\.css"[^>]*>/i,
        () => `<style>${css}</style>`
    );
    html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/gi, '');


    // 2) Tailwind CDN：抓下来内联，保证离线仍有工具类样式
    const twMatch = html.match(/<script\b[^>]*src="(https:\/\/cdn\.tailwindcss\.com[^"]*)"[^>]*><\/script>/i);
    if (twMatch) {
        try {
            const tw = await fetchText(twMatch[1]);
            html = html.replace(twMatch[0], () => `<script>${escapeInlineJs(tw)}</script>`);
        } catch (e) {
            console.warn('[archive-template] Tailwind CDN 内联失败，保留外链', e.message);
        }
    }

    // 3) RemixIcon：CSS + 字体全部 data URI
    const iconMatch = html.match(/<link\b[^>]*href="(https:\/\/cdn\.jsdelivr\.net\/npm\/remixicon[^"]*\.css)"[^>]*>/i);
    if (iconMatch) {
        try {
            const iconCss = await inlineCssAssets(await fetchText(iconMatch[1]), iconMatch[1]);
            html = html.replace(iconMatch[0], () => `<style>${iconCss}</style>`);
        } catch (e) {
            console.warn('[archive-template] RemixIcon 内联失败，保留外链', e.message);
        }
    }

    // 4) 与本地文件无关的链接清掉，避免 file:// 下报 404
    html = html.replace(/<link\b[^>]*rel="manifest"[^>]*>/gi, '');
    html = html.replace(/<link\b[^>]*rel="icon"[^>]*>/gi, '');
    html = html.replace('<head>', '<head>\n<!-- Finance archive template: generated by scripts/build-archive-template.mjs -->');

    // 5) 数据 + 应用脚本统一放到 </body> 前
    html = html.replace('</body>', () => (
        `<script id="finance-archive-data" type="application/json">${DATA_MARKER}</script>\n` +
        `<script type="module">${inlineJs}</script>\n</body>`
    ));

    if (!html.includes(DATA_MARKER)) {
        throw new Error('模板注入点丢失：请检查 index.html 的 script 标签');
    }

    await mkdir(publicDir, { recursive: true });
    await writeFile(outputFile, html, 'utf8');
    const mb = (Buffer.byteLength(html) / 1048576).toFixed(2);
    console.log(`[archive-template] 已生成 ${path.relative(root, outputFile)}（${mb} MB）`);
}

main().catch((e) => {
    console.error('[archive-template] 生成失败', e);
    process.exit(1);
});

