import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import InstallApp from './components/InstallApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <InstallApp />
  </>
);

// Register the service worker (needed for "Install app"). Production only so dev hot-reload is unaffected.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* install prompt simply won't appear; the site still works */
    });
  });
}
