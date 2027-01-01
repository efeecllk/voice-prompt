import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import MainView from './components/MainView';
import Intro from './components/Intro';
import Onboarding from './components/Onboarding';
import UpdateBanner from './components/UpdateBanner';
import { useAppStore } from './stores/appStore';
import { useGlobalShortcut } from './hooks/useGlobalShortcut';
import { useDictation } from './hooks/useDictation';
import { useAppLanguage } from './i18n';

// Lazy load views - not needed at startup
const Settings = lazy(() => import('./components/settings'));
const CommandsView = lazy(() => import('./components/CommandsView'));

function App() {
  useAppLanguage();
  const [view, setView] = useState<'main' | 'settings' | 'api-key' | 'commands'>('main');
  const { theme, apiKeys, apiKeysLoaded, loadApiKeys, onboardingDone, startSetup, setOnboardingDone, targetTerminal, setTargetTerminal } = useAppStore();
  // Decided once the key has loaded, so saving the key mid-onboarding doesn't end it early
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const [introSeen, setIntroSeen] = useState(false);

  // Register global shortcut; recording works from it even with the window hidden
  useGlobalShortcut();
  useDictation();

  // Load API keys from storage on app start
  useEffect(() => {
    loadApiKeys();
  }, [loadApiKeys]);

  useEffect(() => {
    const unlisten = listen('open-settings', () => setView('settings'));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  // First run only; users who already saved a key skip it
  useEffect(() => {
    if (apiKeysLoaded && showOnboarding === null) {
      const firstRun = !onboardingDone && !Object.values(apiKeys).some(Boolean);
      setShowOnboarding(firstRun);
      // A menu bar icon alone is easy to miss
      if (firstRun) {
        startSetup();
        invoke('open_app').catch(console.error);
      }
    }
  }, [apiKeysLoaded, showOnboarding, onboardingDone, apiKeys, startSetup]);

  // Detect terminals on app start and auto-select the best one
  // Priority: ghostty > warp > iterm2 > terminal (dev terminals first)
  useEffect(() => {
    invoke<Array<{id: string, name: string, running: boolean}>>('detect_terminals')
      .then((terminals) => {
        const runningTerminals = terminals.filter(t => t.running);
        if (runningTerminals.length === 0) return;

        // If user manually selected a terminal and it's running, keep it
        // But if it's "terminal" (default macOS) and a dev terminal is also running, prefer the dev one
        const devTerminals = runningTerminals.filter(t => t.id !== 'terminal');
        if (devTerminals.length > 0 && (!targetTerminal || targetTerminal === 'terminal')) {
          setTargetTerminal(devTerminals[0].id);
        } else if (!targetTerminal) {
          setTargetTerminal(runningTerminals[0].id);
        }
      })
      .catch(console.error);
  }, []);

  // Apply theme based on preference
  const applyTheme = useCallback((isDark: boolean) => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  useEffect(() => {
    if (theme === 'system') {
      // Use system preference
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(mediaQuery.matches);

      // Listen for system theme changes
      const handler = (e: MediaQueryListEvent) => applyTheme(e.matches);
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    } else {
      applyTheme(theme === 'dark');
    }
  }, [theme, applyTheme]);

  const finishOnboarding = () => {
    setOnboardingDone(true);
    setShowOnboarding(false);
  };

  const renderView = () => {
    if (showOnboarding && !introSeen) return <Intro onDone={() => setIntroSeen(true)} />;

    if (showOnboarding) {
      return (
        <Onboarding
          onAddKey={() => {
            finishOnboarding();
            setView('api-key');
          }}
          onFinish={finishOnboarding}
        />
      );
    }

    if (view === 'main') {
      return (
        <MainView
          onSettingsClick={() => setView('settings')}
          onAddKey={() => setView('api-key')}
          onCommandsClick={() => setView('commands')}
        />
      );
    }

    return (
      <Suspense fallback={null}>
        {view === 'commands' ? (
          <CommandsView onBack={() => setView('main')} />
        ) : (
          <Settings
            showKey={view === 'api-key'}
            onBack={() => setView('main')}
            onCommandsClick={() => setView('commands')}
          />
        )}
      </Suspense>
    );
  };

  return (
    <div className="h-screen w-screen flex flex-col select-none bg-ground text-ink">
      <UpdateBanner />
      <div className="flex-1 min-h-0">{renderView()}</div>
    </div>
  );
}

export default App;
