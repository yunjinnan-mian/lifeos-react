// ============================================================
// EchoDB：对话存档模块所有 Firestore / Storage 读写的唯一入口。
// 组件与 hook 禁止直接调用 firebase，统一走这一层
// （与 finance 的 src/lib/db.js 同思路，作用域收在 feature 内）。
//
// 数据架构（与旧 gemini_echo.html §16 完全一致，迁移期间契约冻结）：
//   Firestore notes 集合
//     - domain = 'explore'
//     - type   = 'gemini_echo_session' | 'gemini_echo_group'
//     - 分组文档用 kind 区分「分组 / 文件夹」，用 parentId 记录所属文件夹
//     - 会话文档只存轻量元数据（几 KB），turns JSON 放 Storage
//   Storage
//     - sessions/{sessionId}.json     对话正文（已剥离 base64 预览）
//     - attachments/{sessionId}_{imgId}.webp 图片
// ============================================================

import { db, storage } from '../../lib/firebase.js';
import {
    collection, doc, getDocs, setDoc, deleteDoc, query, where,
} from 'firebase/firestore';
import {
    ref, uploadBytes, getDownloadURL, deleteObject, getBytes,
} from 'firebase/storage';
import { ECHO_COLLECTION, ECHO_DOMAIN, ECHO_TYPES, ECHO_KINDS } from './constants.js';

/** 剥离 base64 预览，只保留已上传的云端 URL */
export function stripBase64(turns) {
    return (turns || []).map((t) => ({
        role: t.role,
        hasThought: t.hasThought ?? false,
        thoughtText: t.thoughtText ?? '',
        messageText: t.messageText ?? '',
        timestamp: t.timestamp ?? null,
        images: (t.images || [])
            .filter((img) => img.photoUrl)
            .map((img) => ({
                id: img.id,
                photoUrl: img.photoUrl,
                photoStoragePath: img.photoStoragePath,
            })),
    }));
}

/** turns JSON 上传到 Storage，返回 { path, url } */
async function uploadTurnsJSON(sessionId, turns) {
    const clean = stripBase64(turns);
    const blob = new Blob([JSON.stringify(clean)], { type: 'application/json' });
    const path = `sessions/${sessionId}.json`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, blob);
    const url = await getDownloadURL(storageRef);
    return { path, url };
}

/** Session → Firestore 元数据文档（不含 turns） */
function sessionToMetaDoc(session, turnsStoragePath, turnsUrl) {
    const now = new Date().toISOString();
    return {
        domain: ECHO_DOMAIN,
        type: ECHO_TYPES.session,
        name: session.name ?? '',
        systemInstruction: session.systemInstruction ?? '',
        modelName: session.modelName ?? '',
        turnsStoragePath,
        turnsUrl,
        turnCount: (session.turns || []).length,
        sortOrder: session.sortOrder ?? 0,
        groupId: session.groupId ?? null,
        createdAt: session.createdAt ?? now,
        updatedAt: now,
        firstMessageTime: session.firstMessageTime ?? null,
        lastMessageTime: session.lastMessageTime ?? null,
    };
}

/** Firestore 文档 → Session（turns 恒为 null，由 hook 懒加载） */
function docToSession(id, data) {
    return {
        id,
        name: data.name ?? '未命名会话',
        systemInstruction: data.systemInstruction ?? '',
        modelName: data.modelName ?? '',
        turns: null, // null = 尚未加载
        turnsStoragePath: data.turnsStoragePath ?? null,
        turnsUrl: data.turnsUrl ?? null,
        turnCount: data.turnCount ?? 0,
        sortOrder: data.sortOrder ?? 0,
        groupId: data.groupId ?? null,
        timestamp: data.createdAt ?? data.updatedAt ?? new Date().toISOString(),
        createdAt: data.createdAt ?? new Date().toISOString(),
        updatedAt: data.updatedAt ?? new Date().toISOString(),
        firstMessageTime: data.firstMessageTime ?? null,
        lastMessageTime: data.lastMessageTime ?? null,
    };
}

function sessionsQuery() {
    return query(
        collection(db, ECHO_COLLECTION),
        where('domain', '==', ECHO_DOMAIN),
        where('type', '==', ECHO_TYPES.session)
    );
}

function groupsQuery() {
    return query(
        collection(db, ECHO_COLLECTION),
        where('domain', '==', ECHO_DOMAIN),
        where('type', '==', ECHO_TYPES.group)
    );
}

export const EchoDB = {
    /** 只拉元数据，不含 turns（Sidebar 渲染用） */
    loadSessions: async () => {
        const snap = await getDocs(sessionsQuery());
        const sessions = snap.docs.map((d) => docToSession(d.id, d.data()));
        sessions.sort((a, b) =>
            a.sortOrder !== b.sortOrder
                ? a.sortOrder - b.sortOrder
                : a.name.localeCompare(b.name, 'zh-CN', { numeric: true })
        );
        return sessions;
    },

    loadGroups: async () => {
        const snap = await getDocs(groupsQuery());
        const groups = snap.docs.map((d) => {
            const data = d.data();
            return {
                id: d.id,
                ...data,
                // 旧文档没有 kind/parentId：按普通分组、最外层处理
                kind: data.kind === ECHO_KINDS.folder ? ECHO_KINDS.folder : ECHO_KINDS.group,
                parentId: data.parentId ?? null,
            };
        });
        groups.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        return groups;
    },

    /** 创建新 Session：turns JSON → Storage，元数据 → Firestore */
    createSession: async (session) => {
        const { path, url } = await uploadTurnsJSON(session.id, session.turns || []);
        await setDoc(doc(db, ECHO_COLLECTION, session.id), sessionToMetaDoc(session, path, url));
    },

    /** 更新元数据字段（重命名、System Prompt、sortOrder、groupId） */
    patchSession: async (id, patch) => {
        await setDoc(
            doc(db, ECHO_COLLECTION, id),
            { ...patch, updatedAt: new Date().toISOString() },
            { merge: true }
        );
    },

    saveGroup: async (group) => {
        await setDoc(
            doc(db, ECHO_COLLECTION, group.id),
            {
                domain: ECHO_DOMAIN,
                type: ECHO_TYPES.group,
                name: group.name,
                kind: group.kind === ECHO_KINDS.folder ? ECHO_KINDS.folder : ECHO_KINDS.group,
                parentId: group.parentId ?? null,
                sortOrder: group.sortOrder ?? 0,
                collapsed: group.collapsed ?? false,
                updatedAt: new Date().toISOString(),
            },
            { merge: true }
        );
    },

    deleteGroup: (groupId) => deleteDoc(doc(db, ECHO_COLLECTION, groupId)),

    /** turns 懒加载（Storage SDK getBytes，不走浏览器 fetch，无 CORS 限制） */
    fetchTurns: async (storagePath) => {
        const bytes = await getBytes(ref(storage, storagePath));
        return JSON.parse(new TextDecoder().decode(bytes));
    },

    /**
     * 读取 turns JSON 的原始文本（整库备份用）。
     * 直接返回 Storage 里的文件内容，保证备份与懒加载时读到的字节完全一致；
     * 不解析，避免备份过程因单条会话结构异常而中断。
     */
    fetchTurnsText: async (storagePath) => {
        const bytes = await getBytes(ref(storage, storagePath));
        return new TextDecoder().decode(bytes);
    },

    /**
     * 重传 turns JSON（图片增删后调用）。
     * Storage 同路径上传会覆盖旧文件，但 Download Token 会变，
     * 所以同时 patch Firestore 的 turnsUrl。
     */
    uploadSessionTurns: async (sessionId, turns) => {
        const { path, url } = await uploadTurnsJSON(sessionId, turns);
        await setDoc(
            doc(db, ECHO_COLLECTION, sessionId),
            {
                turnsUrl: url,
                turnsStoragePath: path,
                turnCount: (turns || []).length,
                updatedAt: new Date().toISOString(),
            },
            { merge: true }
        );
        return { path, url };
    },

    /** 删除会话：Firestore 文档 + Storage turns JSON + 所有关联图片 */
    deleteSessionCompletely: async (session) => {
        const imgPaths = [];
        (session.turns || []).forEach((t) => {
            (t.images || []).forEach((img) => {
                if (img.photoStoragePath) imgPaths.push(img.photoStoragePath);
            });
        });

        await deleteDoc(doc(db, ECHO_COLLECTION, session.id));

        const pending = [];
        if (session.turnsStoragePath) {
            pending.push(deleteObject(ref(storage, session.turnsStoragePath)).catch(() => {}));
        }
        imgPaths.forEach((p) => pending.push(deleteObject(ref(storage, p)).catch(() => {})));
        await Promise.all(pending);
    },

    uploadPhoto: async (path, blob) => {
        const storageRef = ref(storage, path);
        await uploadBytes(storageRef, blob);
        return getDownloadURL(storageRef);
    },

    deletePhoto: (storagePath) => deleteObject(ref(storage, storagePath)),
};
