// 文本类导出：Markdown / TXT / 全部用户消息汇总。
// 纯字符串拼接，无副作用（与原 gemini_echo.html §13 的文本导出部分一一对应）。

/** 单会话 Markdown */
export function toMarkdown(session) {
    let md = `# ${session.name}\n\n`;
    if (session.systemInstruction?.trim()) {
        md += `## SYSTEM\n\n${session.systemInstruction.trim()}\n\n---\n\n`;
    }
    (session.turns || []).forEach((turn) => {
        md += `## ${turn.role.toUpperCase()}\n\n`;
        if (turn.hasThought) {
            md += `> **💭 Thoughts**\n>\n> ${turn.thoughtText.replace(/\n/g, '\n> ')}\n\n`;
        }
        md += `${turn.messageText}\n\n---\n\n`;
    });
    return md;
}

/** 单会话 TXT */
export function toTXT(session) {
    let txt = `${session.name}\n${'='.repeat(40)}\n\n`;
    if (session.systemInstruction?.trim()) {
        txt += `【SYSTEM】\n${session.systemInstruction.trim()}\n\n${'-'.repeat(40)}\n\n`;
    }
    (session.turns || []).forEach((turn) => {
        txt += `【${turn.role.toUpperCase()}】\n`;
        if (turn.hasThought) txt += `[思考]: ${turn.thoughtText}\n`;
        txt += `${turn.messageText}\n\n${'-'.repeat(40)}\n\n`;
    });
    return txt;
}

/**
 * 导出当前会话中的用户消息（单会话 Markdown）。
 * 只处理当前已打开的会话，不再跨会话汇总，也不再输出“未加载会话”提示。
 */
export function toUserMarkdown(session) {
    const userTurns = (session.turns || []).filter(
        (t) => t.role === 'user' && (t.messageText || '').trim()
    );
    if (userTurns.length === 0) return '（没有可导出的用户消息）\n';

    let md = `# ${session.name}\n\n`;
    userTurns.forEach((turn) => {
        md += `▶ ${turn.messageText.trim()}\n\n`;
    });
    return md;
}

