import { useAppStore } from '../../stores/appStore';
import { type Account } from '../../lib/cloud';
import { t } from '../../i18n';
import { useSpeak } from '../useSpeak';
import { Button, Row } from '../ui';

interface VoiceFillProps<T> {
  generate: (description: string, account: Account) => Promise<T>;
  onGenerated: (result: T) => void;
  onBusyChange: (busy: boolean) => void;
}

// Describe a prompt out loud and the text model writes it
export default function VoiceFill<T>({ generate, onGenerated, onBusyChange }: VoiceFillProps<T>) {
  const { apiKeys, textProvider } = useAppStore();
  const { phase, error, toggle, stopWhenClosed, blocked } = useSpeak({
    rewrites: true,
    onBusyChange,
    onText: async (text, left) => {
      const result = await generate(text, { provider: textProvider, apiKey: apiKeys[textProvider] });
      left.throwIfAborted();
      onGenerated(result);
    },
  });

  const hint = blocked ?? { idle: t('describe.idle'), recording: t('common.listening'), working: t('describe.generating') }[phase];

  return (
    <div ref={stopWhenClosed} className="rounded-xl bg-card">
      <Row title={t('describe.title')} hint={error ? <span role="alert" className="text-danger">{error}</span> : hint}>
        <Button onClick={toggle} disabled={!!blocked || phase === 'working'}>
          {t(phase === 'recording' ? 'common.stop' : 'describe.speak')}
        </Button>
      </Row>
    </div>
  );
}
