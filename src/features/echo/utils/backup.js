// 整库备份：把每个会话在 Storage 里的 turns JSON 原样打包。
// 为什么用 ZIP 而不是“文件夹”：浏览器没有通用的目录写入能力
// （File System Access API 只有 Chromium 系可用且需要额外权限），
// ZIP 在所有浏览器都能一键下载；解压后就是 manifest.json + sessions/*.json 的目录结构。
import { zipSync, strToU8 } from 'fflate';
import { sanitizeFilename } from './format.js';

/**
 * 按会话名生成备份文件名，重复名字用 (2)/(3) 区分。
 * 为什么不用会话 id：备份是给人看的，id 是一串无意义数字；
 * 但 manifest.json 里仍保留 id，恢复时不依赖文件名。
 *
 * @param {string} sessionName
 * @param {Set<string>} usedNames 已占用的小写文件名集合（会被本次调用写入）
 * @returns {string} 形如 sessions/会话名.json
 */
export function createTurnsFileName(sessionName, usedNames) {
    const base = sanitizeFilename(sessionName || '未命名会话').slice(0, 80) || '未命名会话';
    let file = `${base}.json`;
    let n = 2;
    while (usedNames.has(file.toLowerCase())) {
        file = `${base} (${n}).json`;
        n += 1;
    }
    usedNames.add(file.toLowerCase());
    return `sessions/${file}`;
}

/**
 * @param {{ manifest: object, files: Record<string, string> }} payload
 * @returns {Uint8Array} ZIP 字节
 */
export function buildBackupZip({ manifest, files }) {
    const entries = {
        'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    };
    Object.keys(files).forEach((name) => {
        entries[name] = strToU8(files[name]);
    });
    return zipSync(entries, { level: 6 });
}

/** 触发浏览器下载二进制 ZIP */
export function downloadZip(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
