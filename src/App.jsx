import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import WardrobePage from './pages/WardrobePage.jsx';
import FinancePage from './pages/FinancePage.jsx';
import EchoPage from './pages/EchoPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/wardrobe" element={<WardrobePage />} />
      <Route path="/finance" element={<FinancePage />} />
      <Route path="/echo" element={<EchoPage />} />
    </Routes>
  );
}