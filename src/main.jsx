import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { SettingsProvider } from './hooks/useSettings.jsx';
import { LockGate } from './hooks/useLock.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { initPWA } from './services/pwa.js';
import { hasStoredSession } from './services/cloud.js';
import { initErrorReporting } from './services/errorReport.js';
import './index.css';

initErrorReporting();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <SettingsProvider>
          <LockGate>
            <App />
          </LockGate>
        </SettingsProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>
);

initPWA();

// مزامنة سحابية تلقائية لو المستخدم مسجّل دخول (المكتبة تنحمّل بس لو فيه جلسة)
if (hasStoredSession()) import('./services/sync.js').then((m) => m.startAutoSync());
