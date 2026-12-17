// Gemini Echo — 模块级常量。
// 所有行为参数只在这里改，业务代码里不要散落魔数（与原 gemini_echo.html §1 对齐）。
//
// 集合约定：受 Firebase 宪法约束（只允许 config/items/transactions/projects/tasks/notes/logs
// 七个顶级集合，禁止新建），对话存档仍然写在 notes 集合里，用 domain + type 隔离；
// 不新建 echo_sessions / echo_groups。详见 README「集合约定」一节。

/** 数据集合：会话元数据与分组都写在 notes 集合里，用 domain/type 区分。 */
export const ECHO_COLLECTION = 'notes';
export const ECHO_DOMAIN = 'explore';
export const ECHO_TYPES = {
    session: 'gemini_echo_session',
    group: 'gemini_echo_group',
};

/**
 * 分组文档的层级类型（都写在 gemini_echo_group 文档里，靠 kind 区分）：
 *   folder = 文件夹（装分组，parentId 恒为 null）
 *   group  = 分组（装会话，parentId 指向所属文件夹或 null）
 * 层级最多两层：文件夹 → 分组 → 会话。
 */
export const ECHO_KINDS = {
    group: 'group',
    folder: 'folder',
};

export const ECHO_CONFIG = {
    SCROLL: {
        EST_ITEM_HEIGHT: 260, // 未测量条目的预估高度 (px)
        OVERSCAN: 6,          // 视口上下各额外保留的渲染条目数
    },
    IMAGE: {
        MAX_DIMENSION: 1600,   // 本地兜底压缩：最长边上限 (px)
        JPEG_QUALITY: 0.82,    // 本地兜底压缩质量
        UPLOAD_MAX_WIDTH: 800, // 上传前 WebP 压缩：最长边上限 (px)
        UPLOAD_QUALITY: 0.75,  // 上传前 WebP 压缩质量
        UPLOAD_PRE_MAX: 2048,  // 上传前第一级缩放上限 (px)
    },
    TIMING: {
        SEARCH_DEBOUNCE: 300,   // 搜索输入防抖 (ms)
        CLICK_DELAY: 250,       // 单击/双击冲突消歧延迟 (ms)
        SAVE_DEBOUNCE: 800,     // System Prompt 保存防抖 (ms)
        SAVE_FLASH: 1200,       // System Prompt 保存闪烁持续时长 (ms)
        NAVIGATE_THROTTLE: 300, // 搜索结果上下翻页的连击节流 (ms)
        TOAST: 3000,            // 默认 Toast 时长 (ms)
    },
    SEARCH: {
        EXCERPT_BEFORE: 60,        // 全局搜索摘要：关键词前保留字符数
        EXCERPT_AFTER: 80,         // 全局搜索摘要：关键词后保留字符数
        TRANSLATE_MAX_CHARS: 4000, // 发送至翻译服务的最大字符数
        MAX_GLOBAL_RESULTS: 300,   // 全局搜索最多展示的命中条数（防止结果页 DOM 过大）
    },
    THEME_KEY: 'theme',
};
