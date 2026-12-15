import { memo, useMemo } from 'react';
import { ECHO_CONFIG } from '../constants.js';
import { formatTime } from '../utils/format.js';
import { highlightHtml, renderMarkdown } from '../utils/markdown.js';

/**
 * 单条消息气泡：角色行 + Thoughts 折叠面板 + Markdown 正文 + 附图。
 * 搜索高亮在“脱离 React 管理的 HTML 字符串”里完成，不触碰 React 树。
 */
function MessageBubble({
    turn,
    index,
    thoughtOpen,
    searchQuery,
    onToggleThought,
    onInsertImage,
    onDeleteImage,
    onOpenLightbox,
}) {
    const messageHtml = useMemo(
        () => highlightHtml(renderMarkdown(turn.messageText || ''), searchQuery),
        [turn.messageText, searchQuery]
    );
    const thoughtHtml = useMemo(
        () => highlightHtml(renderMarkdown(turn.thoughtText || ''), searchQuery),
        [turn.thoughtText, searchQuery]
    );

    const role = turn.role === 'user' ? 'user' : 'model';
    const roleLabel = String(turn.role || 'model').toUpperCase();

    const openTranslate = (event) => {
        event.stopPropagation();
        const text = (turn.thoughtText || '').slice(0, ECHO_CONFIG.SEARCH.TRANSLATE_MAX_CHARS);
        window.open(`https://translate.google.com/?sl=auto&tl=zh-CN&text=${encodeURIComponent(text)}`, '_blank');
    };

    return (
        <div className={`msg-wrapper ${role}`} id={`msg-${index}`}>
            <div className={`role-label ${role === 'user' ? 'user' : ''}`}>
                <span className="role-label-left">
                    <span>{roleLabel}</span>
                    {turn.timestamp ? <span className="msg-timestamp">{formatTime(turn.timestamp)}</span> : null}
                </span>
                <span
                    className="add-img-btn-small"
                    role="presentation"
                    title="插入图片"
                    onClick={() => onInsertImage(index)}
                >
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zm-5.04-6.71l-2.75 3.54-1.96-2.36L6.5 17h11l-3.54-4.71z" /></svg>
                </span>
            </div>

            <div className="message-bubble">
                {turn.hasThought && turn.thoughtText ? (
                    <div className={`thought-panel${thoughtOpen ? ' open' : ''}`}>
                        <div
                            className="thought-header"
                            role="presentation"
                            onClick={() => onToggleThought(index)}
                        >
                            <div className="thought-pill">
                                <span className="thought-icon" style={{ display: 'flex', alignItems: 'center' }}>
                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2L14.5 9L22 12L14.5 15L12 22L9.5 15L2 12L9.5 9L12 2Z" /></svg>
                                </span>
                                {' '}
                                <span className="thought-title">Thoughts</span>
                            </div>
                            <button className="trans-btn" type="button" onClick={openTranslate}>Translate</button>
                        </div>
                        <div
                            className="thought-body markdown-body"
                            dangerouslySetInnerHTML={{ __html: thoughtHtml }}
                        />
                    </div>
                ) : null}

                {turn.messageText ? (
                    <div
                        className="message-text markdown-body"
                        dangerouslySetInnerHTML={{ __html: messageHtml }}
                    />
                ) : null}

                {(turn.images || []).map((img) => {
                    const src = img.photoUrl || img.base64 || '';
                    if (!src) return null;
                    return (
                        <div className="img-container" key={img.id}>
                            <img
                                src={src}
                                alt="附图"
                                loading="lazy"
                                style={{ cursor: 'zoom-in' }}
                                onClick={() => onOpenLightbox(src)}
                            />
                            <button
                                className="img-del-btn"
                                type="button"
                                title="删除图片"
                                onClick={() => onDeleteImage(index, img.id)}
                            >
                                ✕
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default memo(MessageBubble);
