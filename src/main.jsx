import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App.jsx';
import { getFinanceArchive } from './features/finance/archive/archiveMode.js';

// 封存副本以 file:// 打开时没有可用的路由基址，也不该出现主页/衣橱入口；
// 直接渲染 Finance，保持与线上一致的工具界面。
const archive = getFinanceArchive();
if (archive) {
  document.title = `Finance 封存 · ${archive.year}`;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {archive ? (
      <App />
    ) : (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    )}
  </StrictMode>
);
