import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { SettingsProvider } from './hooks/useSettings.jsx';
import { LockGate } from './hooks/useLock.jsx';
import { initPWA } from './services/pwa.js';
import { hasStoredSession } from './services/cloud.js';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <SettingsProvider>
        <LockGate>
          <App />
        </LockGate>
      </SettingsProvider>
    </BrowserRouter>
  </StrictMode>
);

initPWA();

// مزامنة سحابية تلقائية لو المستخدم مسجّل دخول (المكتبة تنحمّل بس لو فيه جلسة)
if (hasStoredSession()) import('./services/sync.js').then((m) => m.startAutoSync());
