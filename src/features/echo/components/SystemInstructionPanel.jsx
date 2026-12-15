import { useEffect, useRef, useState } from 'react';
import { ECHO_CONFIG } from '../constants.js';

/**
 * System Instructions 面板：输入即写本地 state，防抖 800ms 后写云端，
 * 保存成功后 textarea 闪一次绿框（与原实现一致）。
 */
export default function SystemInstructionPanel({ session, onLocalChange, onPersist }) {
    const [flash, setFlash] = useState(false);
    const debounceRef = useRef(null);
    const flashTimerRef = useRef(null);

    // 只做定时器清理；flash 的复位由父级 key={session.id} 触发的重挂载完成
    useEffect(() => () => {
        clearTimeout(debounceRef.current);
        clearTimeout(flashTimerRef.current);
    }, []);

    const handleInput = (event) => {
        const value = event.target.value;
        onLocalChange(session.id, value);
        clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            onPersist(session.id, value);
            setFlash(true);
            clearTimeout(flashTimerRef.current);
            flashTimerRef.current = setTimeout(() => setFlash(false), ECHO_CONFIG.TIMING.SAVE_FLASH);
        }, ECHO_CONFIG.TIMING.SAVE_DEBOUNCE);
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
                value={session.systemInstruction || ''}
                onChange={handleInput}
            />
        </div>
    );
}
