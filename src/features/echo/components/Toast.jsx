export default function Toast({ toast }) {
    return (
        <div className={`fb-toast${toast?.visible ? ' show' : ''}`} style={{ whiteSpace: 'pre-line' }}>
            {toast?.msg || ''}
        </div>
    );
}
