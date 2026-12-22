import './app.css';
import { initApp } from './app.js';

initApp(document, window);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in unsupported/insecure contexts
    });
  });
}
