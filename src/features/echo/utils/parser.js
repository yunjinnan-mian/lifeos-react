// 纯函数：把 Gemini 导出的 JSON 归一化为 Turn 数组。
// 无 DOM / 无状态副作用（与原 gemini_echo.html §8 一一对应）。
//
// Turn 形状：
// {
//   role:        'user' | 'model',
//   hasThought:  boolean,
//   thoughtText: string,
//   messageText: string,
//   images:      Array<{ id, base64?, photoUrl?, photoStoragePath? }>,
//   timestamp:   string | null,   // ISO 8601
// }

/**
 * @param {unknown} data 解析后的 JSON
 * @returns {Array|null} Turn 数组；无法识别结构时返回 null
 */
export function parseGeminiData(data) {
    let rawChunks = [];
    if (data?.chunkedPrompt?.chunks) rawChunks = data.chunkedPrompt.chunks;
    else if (Array.isArray(data?.contents)) rawChunks = data.contents;
    else if (Array.isArray(data)) rawChunks = data;
    else return null;

    // 统一每个 chunk 为 { role, isThought, text, createTime }
    const items = rawChunks.map((chunk) => {
        let text = '';
        let isThought = chunk.isThought === true;
        if (Array.isArray(chunk.parts)) {
            text = chunk.parts.map((p) => p.text || '').join('');
            if (!isThought && chunk.parts.some((p) => p.thought === true)) isThought = true;
        } else if (chunk.text) {
            text = chunk.text;
        }
        return { role: chunk.role || 'model', isThought, text, createTime: chunk.createTime || null };
    });

    // 合并连续同角色 chunk
    const turns = [];
    if (items.length === 0) return turns;

    let current = { role: items[0].role, thoughts: [], messages: [], timestamp: items[0].createTime };
    addItem(items[0], current);

    for (let i = 1; i < items.length; i++) {
        const item = items[i];
        if (item.role === current.role) {
            addItem(item, current);
        } else {
            turns.push(finalize(current));
            current = { role: item.role, thoughts: [], messages: [], timestamp: item.createTime };
            addItem(item, current);
        }
    }
    turns.push(finalize(current));
    return turns;
}

function addItem(item, turn) {
    if (item.isThought) turn.thoughts.push(item.text);
    else turn.messages.push(item.text);
}

function finalize(turn) {
    return {
        role: turn.role,
        hasThought: turn.thoughts.length > 0,
        thoughtText: turn.thoughts.join('\n\n'),
        messageText: smartJoin(turn.messages),
        images: turn.images || [],
        timestamp: turn.timestamp || null,
    };
}

/**
 * 拼接被分块的消息，并尝试修复跨越 chunk 边界被切断的 Markdown 标记
 * （例如 **bold** → ** bold **）。
 */
function smartJoin(messages) {
    if (messages.length === 0) return '';
    if (messages.length === 1) return messages[0];

    let result = messages.join('');

    // 修复被切断的粗体标记
    result = result.replace(/\*\*([^*\n]+?)\*\*([^*]*?)\*\*/g, (match, p1, p2) =>
        p2.includes('\n') ? match : `**${p1}${p2}**`
    );
    // 修复被切断的行内代码标记
    result = result.replace(/`([^`\n]+?)`([^`]*?)`/g, (match, p1, p2) =>
        p2.includes('\n') ? match : `\`${p1}${p2}\``
    );
    return result;
}
