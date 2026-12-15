export default function SyncBadge({ sync }) {
    const state = sync?.state ?? 'idle';
    const label = sync?.label ?? '云端';
    return (
        <div className={`sync-badge ${state}`} title="Firebase 同步状态">
            <div className="sync-dot" />
            <span>{label}</span>
        </div>
    );
}
