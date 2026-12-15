import { useNavigate } from 'react-router-dom';
import Echo from '../features/echo/index.jsx';
import NavButton from '../components/NavButton.jsx';

export default function EchoPage() {
    const navigate = useNavigate();

    return (
        <div className="echo-scope">
            <Echo />
            <NavButton onClick={() => navigate('/')} title="返回主页" top="64px">🏝️</NavButton>
        </div>
    );
}
