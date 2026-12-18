import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover cleanly once if a cached tab requests a stale hashed chunk after a fresh deploy
window.addEventListener('vite:preloadError', (event) => {
  try {
    const key = 'arsenal_chunk_reload_at';
    const last = Number(window.sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 15_000) {
      event.preventDefault();
      window.sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    // Ignore restricted storage
  }
});

createRoot(document.getElementById('root')!).render(<App />);
