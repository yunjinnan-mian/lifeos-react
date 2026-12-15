// 图片压缩：两级 WebP（先缩到 preMax，再缩到 maxW），与原 DB.compress 一致。
import { ECHO_CONFIG } from '../constants.js';

/**
 * 把用户选择的图片压成 WebP Blob。
 * @param {File} file
 * @returns {Promise<Blob>}
 */
export function compressWebp(
    file,
    maxW = ECHO_CONFIG.IMAGE.UPLOAD_MAX_WIDTH,
    quality = ECHO_CONFIG.IMAGE.UPLOAD_QUALITY,
    preMax = ECHO_CONFIG.IMAGE.UPLOAD_PRE_MAX
) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            let w = img.width;
            let h = img.height;
            if (w > preMax || h > preMax) {
                const s = Math.min(preMax / w, preMax / h);
                w = (w * s) | 0;
                h = (h * s) | 0;
            }
            if (w > maxW || h > maxW) {
                if (w > h) { h = (h * maxW) / w | 0; w = maxW; }
                else { w = (w * maxW) / h | 0; h = maxW; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            canvas.toBlob(
                (blob) => {
                    if (blob) resolve(blob);
                    else canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('compress fail'))), 'image/jpeg', quality);
                },
                'image/webp',
                quality
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('image load fail'));
        };
        img.src = objectUrl;
    });
}
