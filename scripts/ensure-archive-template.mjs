// ============================================================
// 开发前检查：封存模板是否比源码旧？
// 旧了（或不存在）就重建一次，避免 npm run dev 里导出到旧版本工具。
// ============================================================

import { spawn } from 'node:child_process';
import { stat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const template = path.join(root, 'public', 'finance-archive-template.html');

async function newestMtime(dir) {
    let newest = 0;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) newest = Math.max(newest, await newestMtime(full));
        else if (/\.(js|jsx|css|html|json)$/i.test(entry.name)) {
            newest = Math.max(newest, (await stat(full)).mtimeMs);
        }
    }
    return newest;
}

async function main() {
    let templateTime = 0;
    try { templateTime = (await stat(template)).mtimeMs; } catch { /* 不存在 */ }

    const sourceTime = Math.max(
        await newestMtime(path.join(root, 'src')),
        (await stat(path.join(root, 'index.html'))).mtimeMs,
        (await stat(path.join(root, 'vite.config.js'))).mtimeMs,
        (await stat(path.join(root, 'package.json'))).mtimeMs,
    );

    if (templateTime >= sourceTime) {
        console.log('[archive-template] 已是最新');
        return;
    }

    console.log('[archive-template] 检测到源码更新，重新生成封存模板…');
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'build-archive-template.mjs')], {
        cwd: root,
        stdio: 'inherit',
    });
    await new Promise((resolve, reject) => {
        child.on('exit', code => code === 0 ? resolve() : reject(new Error(`模板生成失败（${code}）`)));
        child.on('error', reject);
    });
}

main().catch((e) => {
    console.error('[archive-template] 检查失败', e);
    process.exit(1);
});
