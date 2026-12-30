import { useAppStore } from '../stores/appStore';
import { VOICE_COMMANDS } from '../lib/voiceCommands';
import { useAccessibility, useTemplate } from './hooks';
import DictationPanel from './DictationPanel';
import ResultCard from './ResultCard';
import History from './History';
import { AppLogoIcon, ChevronIcon, SettingsIcon } from './icons';
import { Button, ErrorText, IconButton, Notice, Segmented } from './ui';

interface MainViewProps {
  onSettingsClick: () => void;
  onAddKey: () => void;
  onCommandsClick: () => void;
}

export default function MainView({ onSettingsClick, onAddKey, onCommandsClick }: MainViewProps) {
  const {
    mode, setMode, isRecording, isProcessing, currentTurkish, currentEnglish, error, typeAtCursor,
    setOutputPrompt,
  } = useAppStore();
  const accessibility = useAccessibility();
  const template = useTemplate();

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 flex-none items-center justify-between pl-4 pr-2.5">
        <div className="flex items-center gap-2">
          <AppLogoIcon size={18} />
          <h1 className="text-body font-semibold">Voice Prompt</h1>
        </div>
        <IconButton label="Settings" onClick={onSettingsClick}>
          <SettingsIcon size={16} />
        </IconButton>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-2.5 px-3">
        <DictationPanel onEngineClick={onSettingsClick} onAddKey={onAddKey} />

        {template ? (
          // A template replaces both modes, so it takes their place
          <Notice action={<Button onClick={() => setOutputPrompt('default-translation')}>Turn off</Button>}>
            {template.name} rewrites everything you say.
          </Notice>
        ) : (
          <Segmented
            label="What to type"
            value={mode}
            onChange={setMode}
            disabled={isRecording || isProcessing}
            options={[
              { value: 'translate', label: 'Translate to English' },
              { value: 'dictate', label: 'Dictate' },
            ]}
          />
        )}

        <div className="-mx-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
          {error && <ErrorText>{error}</ErrorText>}

          {typeAtCursor && !accessibility.granted && (
            <Notice action={<Button onClick={accessibility.request}>Allow</Button>}>
              macOS needs your permission before Voice Prompt can type for you.
            </Notice>
          )}

          {(currentTurkish || currentEnglish) && <ResultCard />}

          <button
            type="button"
            onClick={onCommandsClick}
            className="flex h-10 w-full items-center gap-2 rounded-xl bg-card px-3 transition-colors hover:bg-card/70"
          >
            <span className="flex-none text-body font-medium">Voice commands</span>
            <span className="flex min-w-0 flex-1 justify-end gap-2.5 overflow-hidden font-mono text-label text-amber-ink">
              {VOICE_COMMANDS.slice(0, 3).map((c) => (
                <span key={c.command}>{c.command}</span>
              ))}
            </span>
            <ChevronIcon size={12} className="flex-none -rotate-90 text-muted" />
          </button>

          <History />
        </div>
      </main>
    </div>
  );
}
