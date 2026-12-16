import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import WardrobePage from './pages/WardrobePage.jsx';
import FinancePage from './pages/FinancePage.jsx';
import EchoPage from './pages/EchoPage.jsx';
import Finance from './features/finance/index.jsx';
import { isFinanceArchive } from './features/finance/archive/archiveMode.js';

export default function App() {
  // 封存副本：不挂路由，直接展示 Finance 工具本体。
  // Finance 内部不依赖 useNavigate，file:// 下也能正常切换各页面。
  if (isFinanceArchive()) {
    return (
      <div className="fin-scope">
        <Finance />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/wardrobe" element={<WardrobePage />} />
      <Route path="/finance" element={<FinancePage />} />
      <Route path="/echo" element={<EchoPage />} />
    </Routes>
  );
}