import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/nunito-sans';
import './index.css';
import App from './App';
import { installAudioUnlock } from './audio/sound';
import { registerSW } from 'virtual:pwa-register';
import { notify } from './store/ui';
import { t } from './i18n/az';
import { db } from './db/db';

installAudioUnlock();

db.open().catch(() => notify(t.errors.dbUnavailable, 'error'));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      localStorage.setItem('bilik-carxi-offline', '1');
      notify(t.app.offlineReady, 'success');
    },
    onNeedRefresh() {
      notify(t.app.updateReady, 'info');
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
