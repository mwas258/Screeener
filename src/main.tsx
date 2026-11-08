import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import InstallApp from './components/InstallApp.tsx';
import './index.css';
import { ThemeProvider } from './theme-context.tsx';

// If the website is hosted separately from the API, set VITE_API_BASE_URL (e.g. https://my-api.onrender.com) at build time.
// Every '/api/...' request is then sent there. Unset = same host (Vercel, Render single service, Docker, local).
const API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
if (API_BASE) {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    typeof input === 'string' && input.startsWith('/api') ? nativeFetch(API_BASE + input, init) : nativeFetch(input, init);
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
    <InstallApp />
  </ThemeProvider>
);

// Register the service worker (needed for "Install app"). Production only so dev hot-reload is unaffected.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* install prompt simply won't appear; the site still works */
    });
  });
}
