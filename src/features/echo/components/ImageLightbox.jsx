import { useEffect } from 'react';

export default function ImageLightbox({ src, onClose }) {
    useEffect(() => {
        if (!src) return undefined;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [src]);

    if (!src) return null;

    return (
        <div
            className="lightbox-overlay open"
            onClick={onClose}
            role="presentation"
            title="关闭（Esc）"
        >
            <button className="lightbox-close" type="button" onClick={onClose} title="关闭（Esc）">✕</button>
            {/* 图片本身阻止冒泡，避免点击图片也触发关闭 */}
            <img
                src={src}
                alt="预览"
                onClick={(e) => e.stopPropagation()}
                style={{ cursor: 'default' }}
            />
        </div>
    );
}
