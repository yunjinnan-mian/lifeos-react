// 通用小工具（与原 gemini_echo.html §3 一一对应）。

let idSeq = 0;

/** 防碰撞唯一 ID（计数器 + 时间戳 + 随机串） */
export function generateId() {
    idSeq += 1;
    return `${Date.now()}-${idSeq}-${Math.random().toString(36).slice(2, 7)}`;
}

/** 去掉 Windows/Unix 文件名非法字符 */
export function sanitizeFilename(name) {
    return String(name || '').replace(/[/\\:*?"<>|]/g, '_').trim() || 'export';
}

/**
 * 把 UTC ISO 时间格式化为可读本地时间（Asia/Shanghai）。
 * 解析失败时回退为原字符串截断。
 */
export function formatTime(isoStr, { showDate = true, showTime = true } = {}) {
    try {
        const d = new Date(isoStr);
        const opt = { timeZone: 'Asia/Shanghai', hour12: false };
        if (showDate) { opt.month = '2-digit'; opt.day = '2-digit'; }
        if (showTime) { opt.hour = '2-digit'; opt.minute = '2-digit'; }
        return d.toLocaleString('zh-CN', opt);
    } catch {
        return isoStr ? isoStr.slice(0, 16) : '';
    }
}

/** 浏览器端触发下载 */
export function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/** 第一条带时间戳的 turn 的时间 */
export function deriveFirstMessageTime(turns) {
    if (!Array.isArray(turns)) return null;
    for (const t of turns) {
        if (t.timestamp) return t.timestamp;
    }
    return null;
}

/** 最后一条带时间戳的 turn 的时间 */
export function deriveLastMessageTime(turns) {
    if (!Array.isArray(turns)) return null;
    for (let i = turns.length - 1; i >= 0; i--) {
        if (turns[i].timestamp) return turns[i].timestamp;
    }
    return null;
}

/** 估算 HTML 导出体积（MB），用于超过 20MB 时二次确认 */
export function estimateExportSizeMB(sessions) {
    let total = 0;
    (sessions || []).forEach((s) =>
        (s.turns || []).forEach((t) =>
            (t.images || []).forEach((img) => {
                total += (img.base64 || '').length;
            })
        )
    );
    return ((total / 1.37) + 512 * 1024) / (1024 * 1024);
}

/**
 * 侧栏会话条目的信息行：优先用已加载 turns 的首尾时间，
 * 未加载时退回导入时提取的 firstMessageTime / lastMessageTime。
 */
export function sessionInfoText(session) {
    const turns = Array.isArray(session.turns) ? session.turns : [];
    const count = turns.length || session.turnCount || 0;

    const firstTs = (turns.length > 0 && turns[0].timestamp)
        ? turns[0].timestamp
        : session.firstMessageTime;
    const lastTs = (turns.length > 0 && turns[turns.length - 1].timestamp)
        ? turns[turns.length - 1].timestamp
        : session.lastMessageTime;

    if (firstTs && lastTs && firstTs !== lastTs) {
        return `${count} 条 • ${formatTime(firstTs)} → ${formatTime(lastTs)}`;
    }
    if (firstTs) {
        return `${count} 条 • ${new Date(firstTs).toLocaleDateString()}`;
    }
    return `${count} 条对话`;
}
