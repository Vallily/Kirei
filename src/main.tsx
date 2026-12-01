import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { TranslationProvider } from './i18n/TranslationContext';
import { ToastProvider } from './components/UI/Toast';

// Disable default context menu globally to provide a native app feel,
// but allow it for input elements so users can paste text.
document.addEventListener('contextmenu', e => {
  if (e.target instanceof HTMLInputElement) return;
  e.preventDefault();
});

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <TranslationProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </TranslationProvider>
  </StrictMode>
);
