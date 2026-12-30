import { useAppStore } from '../stores/appStore';
import { VOICE_COMMANDS } from '../lib/voiceCommands';
import { Toggle, ViewHeader } from './ui';

export default function CommandsView({ onBack }: { onBack: () => void }) {
  const { voiceCommands, setVoiceCommands } = useAppStore();

  return (
    <div className="flex h-full flex-col">
      <ViewHeader title="Voice commands" onBack={onBack}>
        <div className="pr-1.5">
          <Toggle label="Voice commands" checked={voiceCommands} onChange={setVoiceCommands} />
        </div>
      </ViewHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <p className="px-1 pb-3 text-body text-muted">
          {voiceCommands
            ? 'Start with one of these phrases to type a Claude Code command. Where you see …, keep talking to add your message.'
            : 'Turned off. Everything you say is typed as you said it.'}
        </p>
        <ul className={`divide-y divide-line rounded-xl bg-card ${voiceCommands ? '' : 'opacity-60'}`}>
          {VOICE_COMMANDS.map((c) => (
            <li key={c.command} className="px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-title font-medium">“{c.phrases[0]}”</p>
                <p className="flex-none font-mono text-body font-semibold text-amber-ink">
                  {c.command}
                  {c.takesText && <span className="font-normal text-muted"> …</span>}
                </p>
              </div>
              <p className="mt-0.5 text-label text-muted">{c.description}</p>
              {c.phrases.length > 1 && (
                <p className="mt-0.5 text-label text-muted">
                  Also {c.phrases.slice(1).map((p) => `“${p}”`).join(', ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
