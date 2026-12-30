import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './styles/index.css';

// Loaded on demand so the HUD window never runs the app's store, shortcut or recorder
const root = getCurrentWindow().label === 'hud' ? import('./components/Hud') : import('./App');

root.then(({ default: Root }) => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>
  );
});
