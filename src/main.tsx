import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './styles/index.css';

async function loadApp() {
  const [app, { useAppStore }, { applyAppLanguage }] = await Promise.all([
    import('./App'),
    import('./stores/appStore'),
    import('./lib/appLanguage'),
  ]);
  await applyAppLanguage(useAppStore.getState().appLanguage);
  return app;
}

// Loaded on demand so the HUD window never runs the app's store, shortcut or recorder
const root = getCurrentWindow().label === 'hud' ? import('./components/Hud') : loadApp();

root.then(({ default: Root }) => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>
  );
});
