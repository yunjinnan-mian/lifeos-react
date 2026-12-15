/* 主页：保留右侧三个固定入口（衣柜 / 记账 / Gemini Echo），
   页面本身只显示问候语与当天日期。 */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import NavButton from '../components/NavButton.jsx';
import './HomePage.css';

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function greetingOf(hour) {
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 13) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export default function HomePage() {
  const navigate = useNavigate();

  const { greeting, dateText } = useMemo(() => {
    const now = new Date();
    return {
      greeting: greetingOf(now.getHours()),
      dateText: `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAYS[now.getDay()]}`,
    };
  }, []);

  const openEcho = () => window.open('/gemini_echo.html', '_blank');

  return (
    <div className="home-scope">
      {/* 三个固定入口：位置、图标、去向与之前保持一致 */}
      <NavButton onClick={() => navigate('/wardrobe')} title="衣柜">👗</NavButton>
      <NavButton onClick={() => navigate('/finance')} title="记账" top="60px">💰</NavButton>
      <NavButton onClick={openEcho} title="Gemini Echo" top="108px">✦</NavButton>

      <main className="home-main">
        <p className="home-eyebrow">LIFE · OS</p>
        <h1 className="home-greeting">{greeting}</h1>
        <p className="home-date">{dateText}</p>

        <div className="home-divider" />

        <nav className="home-entries">
          <button className="home-entry" type="button" onClick={() => navigate('/wardrobe')}>
            <span className="home-entry-emoji">👗</span>
            <span className="home-entry-name">衣橱</span>
          </button>
          <button className="home-entry" type="button" onClick={() => navigate('/finance')}>
            <span className="home-entry-emoji">💰</span>
            <span className="home-entry-name">理财</span>
          </button>
          <button className="home-entry" type="button" onClick={openEcho}>
            <span className="home-entry-emoji">✦</span>
            <span className="home-entry-name">对话存档</span>
          </button>
        </nav>

        <p className="home-foot">衣橱 · 理财 · 对话存档</p>
      </main>
    </div>
  );
}
