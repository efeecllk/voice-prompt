import { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { transcribeAudio } from '../../lib/openai';
import { useMicRecorder } from '../../hooks/useMicRecorder';
import { Button, Row } from '../ui';

interface VoiceFillProps<T> {
  generate: (description: string, apiKey: string) => Promise<T>;
  onGenerated: (result: T) => void;
  onBusyChange: (busy: boolean) => void;
}

// Describe a prompt out loud and OpenAI writes it
export default function VoiceFill<T>({ generate, onGenerated, onBusyChange }: VoiceFillProps<T>) {
  const { apiKey, sourceLanguage } = useAppStore();
  const [phase, setPhase] = useState<'idle' | 'recording' | 'generating'>('idle');
  const [error, setError] = useState<string | null>(null);

  const enter = (next: typeof phase) => {
    setPhase(next);
    onBusyChange(next !== 'idle');
  };

  const fail = (message: string) => {
    setError(message);
    enter('idle');
  };

  const mic = useMicRecorder(async (audio) => {
    try {
      const { text } = await transcribeAudio(audio, apiKey, sourceLanguage);
      if (!text.trim()) return fail("Didn't catch that. Try again.");
      onGenerated(await generate(text, apiKey));
      enter('idle');
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }, fail);

  const toggle = async () => {
    if (phase === 'recording') {
      enter('generating');
      mic.stop();
      return;
    }
    setError(null);
    if (await mic.start()) enter('recording');
  };

  const hint = !apiKey
    ? 'Needs an OpenAI API key'
    : { idle: 'Say what it should do and OpenAI writes it', recording: 'Listening', generating: 'Writing it' }[phase];

  return (
    <div className="rounded-xl bg-card">
      <Row title="Describe it out loud" hint={error ? <span role="alert" className="text-danger">{error}</span> : hint}>
        <Button onClick={toggle} disabled={!apiKey || phase === 'generating'}>
          {phase === 'recording' ? 'Stop' : 'Speak'}
        </Button>
      </Row>
    </div>
  );
}
