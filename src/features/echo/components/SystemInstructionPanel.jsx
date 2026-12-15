import { useCallback, useEffect, useRef, useState } from 'react';
import { ECHO_CONFIG } from '../constants.js';

/**
 * System Instructions 面板。
 *
 * 性能约束：输入时只更新组件内部 state + 父级的一个 ref（onDraft），
 * 不直接改 sessions 数组，避免每敲一个字都重建整棵会话列表。
 * 防抖 800ms / 失焦 / 组件卸载时再 onCommit（写本地 + 云端）。
 */
export default function SystemInstructionPanel({ session, onDraft, onCommit }) {
    const [text, setText] = useState(session.systemInstruction || '');
    const [flash, setFlash] = useState(false);
    const debounceRef = useRef(null);
    const flashTimerRef = useRef(null);
    const latestRef = useRef(text);
    const committedRef = useRef(session.systemInstruction || '');

    const commit = useCallback((withFlash) => {
        const value = latestRef.current;
        if (value === committedRef.current) return;
        committedRef.current = value;
        onCommit(session.id, value);
        if (withFlash) {
            setFlash(true);
            clearTimeout(flashTimerRef.current);
            flashTimerRef.current = setTimeout(() => setFlash(false), ECHO_CONFIG.TIMING.SAVE_FLASH);
        }
    }, [onCommit, session.id]);

    // 把最新的 commit 存进 ref，供“卸载清理”调用（清理函数只注册一次，不随 props 变化重建）
    const commitRef = useRef(commit);
    useEffect(() => {
        commitRef.current = commit;
    }, [commit]);

    // 切会话/离开页面时把最后不到 800ms 的输入补落一次，避免丢字
    useEffect(() => () => {
        clearTimeout(debounceRef.current);
        clearTimeout(flashTimerRef.current);
        commitRef.current(false);
    }, []);

    const handleInput = (event) => {
        const value = event.target.value;
        setText(value);
        latestRef.current = value;
        onDraft(session.id, value);
        clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => commit(true), ECHO_CONFIG.TIMING.SAVE_DEBOUNCE);
    };

    const handleBlur = () => {
        clearTimeout(debounceRef.current);
        commit(true);
    };

    return (
        <div className="system-instruction-wrapper">
            <div className="system-instruction-label">
                <span className="system-instruction-label-text">
                    <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 15l-5-5 1.41-1.41L12 14.17l7.59-7.59L21 8l-9 9z" /></svg>
                    System Instructions
                </span>
                {session.modelName ? <span className="model-name-pill">{session.modelName}</span> : null}
            </div>
            <textarea
                className={`system-instruction-textarea${flash ? ' saved-flash' : ''}`}
                placeholder="在此输入 System Prompt / Instructions（留空则忽略）"
                value={text}
                onChange={handleInput}
                onBlur={handleBlur}
            />
        </div>
    );
}

