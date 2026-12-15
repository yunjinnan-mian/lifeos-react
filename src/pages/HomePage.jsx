/* 主页：问候语 + 日期 + 三个模块入口。
   入口是纯排版式设计：彩色小序号 + 大字名称，悬停时划出并上色。 */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import './HomePage.css';

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const ENTRIES = [
  { index: '01', key: 'wardrobe', name: '衣橱', tone: 'wardrobe', to: '/wardrobe' },
  { index: '02', key: 'finance', name: '理财', tone: 'finance', to: '/finance' },
  { index: '03', key: 'echo', name: '对话存档', tone: 'echo', to: null },
];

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

  const handleEntry = (entry) => {
    if (entry.to) navigate(entry.to);
    else window.open('/gemini_echo.html', '_blank');
  };

  return (
    <div className="home-scope">
      <main className="home-main">
        <p className="home-eyebrow">LIFE · OS</p>
        <h1 className="home-greeting">{greeting}</h1>
        <p className="home-date">{dateText}</p>

        <nav className="home-entries" aria-label="模块入口">
          {ENTRIES.map((entry) => (
            <button
              key={entry.key}
              type="button"
              className={`home-entry home-entry--${entry.tone}`}
              onClick={() => handleEntry(entry)}
            >
              <span className="home-entry-index">{entry.index}</span>
              <span className="home-entry-name">{entry.name}</span>
            </button>
          ))}
        </nav>
      </main>
    </div>
  );
}
