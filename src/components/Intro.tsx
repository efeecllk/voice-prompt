import { useState, type ReactNode } from 'react';
import { useAppStore } from '../stores/appStore';
import { phrasesFor } from '../lib/voiceCommands';
import { voiceSetup } from '../i18n/voice';
import { appLanguage, t, tx } from '../i18n';
import Caret from './Caret';
import { Button, Shortcut } from './ui';

const ENGLISH = 'Fix the bug on the login page';
const SPANISH = 'Corrige el error de la página de inicio de sesión';
const COMMANDS = ['/plan', '/code-review', '/compact'];
const WAVE = [22, 38, 64, 46, 82, 58, 30, 52, 94, 70, 42, 60, 88, 50, 34, 72, 100, 62, 40, 54, 78, 44, 28, 48, 66, 36, 24, 18];

const wordsOf = (text: string, language: string) =>
  Array.from(new Intl.Segmenter(language, { granularity: 'word' }).segment(text), ({ segment }) => segment);

const Appear = ({ after, children }: { after: number; children: ReactNode }) => (
  <span className="intro-appear" style={{ animationDelay: `${after}ms` }}>{children}</span>
);

function Typed({ text, language, after }: { text: string; language: string; after: number }) {
  const words = wordsOf(text, language);
  return (
    <p dir="auto" className="text-hero font-medium tracking-[-0.012em]">
      {words.map((word, i) => <Appear key={i} after={after + i * 110}>{word}</Appear>)}
      <Appear after={after + words.length * 110}><Caret /></Appear>
    </p>
  );
}

const Wave = () => (
  <div className="flex h-9 min-w-0 flex-1 items-center justify-between">
    {WAVE.map((height, i) => (
      <span key={i} className="intro-speak w-[3px] rounded-full bg-amber" style={{ height: `${height}%`, animationDelay: `${(i * 137) % 450}ms` }} />
    ))}
  </div>
);

function Speaking({ shortcut }: { shortcut: string }) {
  return (
    <>
      <div className="flex-1 rounded-xl bg-display-raised px-4 py-3.5">
        <Typed text={t('intro.example')} language={appLanguage()} after={1000} />
      </div>
      <div className="flex items-center gap-4">
        <span className="intro-press"><Shortcut value={shortcut} className="bg-display-raised text-display-ink" /></span>
        <Wave />
      </div>
    </>
  );
}

function Commands({ phraseOf }: { phraseOf: (command: string) => string }) {
  return (
    <ul className="flex flex-1 flex-col justify-center gap-2.5">
      {COMMANDS.map((command, i) => (
        <li key={command} className="flex items-center justify-between gap-3 rounded-xl bg-display-raised px-3.5 py-3">
          <span dir="auto" className="min-w-0 text-body font-medium"><Appear after={300 + i * 700}>{phraseOf(command)}</Appear></span>
          <span dir="ltr" className="flex-none font-mono text-body text-amber"><Appear after={650 + i * 700}>{command}</Appear></span>
        </li>
      ))}
    </ul>
  );
}

function InEnglish() {
  const inEnglish = appLanguage() === 'en';
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <p dir="auto" lang={inEnglish ? 'es' : undefined} className="text-title font-medium text-display-muted">
        <Appear after={200}>{inEnglish ? SPANISH : t('intro.example')}</Appear>
      </p>
      <div className="h-px bg-display-raised" />
      <div dir="ltr"><Typed text={ENGLISH} language="en" after={900} /></div>
    </div>
  );
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const settings = useAppStore();
  const { shortcut, appleSupported } = settings;
  const [reached, setReached] = useState(0);
  const setup = voiceSetup(settings);
  const phraseOf = (command: string) => phrasesFor(command, setup)[0];

  const scenes = [
    {
      picture: <Speaking shortcut={shortcut} />,
      title: 'Voice Prompt',
      text: <>{tx('panel.prompt', { shortcut: <Shortcut value={shortcut} /> })} {t('panel.landsWordsCursor')}</>,
    },
    {
      picture: <Commands phraseOf={phraseOf} />,
      title: t('commands.title'),
      text: t('typing.commandsHint', { phrase: phraseOf('/plan'), command: '/plan' }),
    },
    ...(appleSupported
      ? [{ picture: <InEnglish />, title: t('onboarding.toEnglishHint'), text: t('engine.deviceHint') }]
      : []),
  ];
  const scene = Math.min(reached, scenes.length - 1);
  const { picture, title, text } = scenes[scene];
  const last = scene === scenes.length - 1;

  return (
    <div className="flex h-full flex-col px-3 pb-3 pt-3">
      <div key={scene} aria-hidden="true" className="flex h-[292px] flex-none flex-col gap-4 rounded-2xl bg-display p-[18px] text-display-ink">
        {picture}
      </div>
      <main className="min-h-0 flex-1 overflow-y-auto px-2 pt-6">
        <h1 className="text-[26px] font-bold leading-8 tracking-[-0.022em]">{title}</h1>
        <p className="mt-2 text-title font-normal text-muted">{text}</p>
      </main>
      <footer className="flex items-center gap-2 ps-2 pt-3">
        <div role="img" aria-label={t('onboarding.step', { step: scene + 1, total: scenes.length })} className="flex flex-1 gap-1.5">
          {scenes.map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === scene ? 'bg-ink' : 'bg-ink/20'}`} />
          ))}
        </div>
        {!last && <Button className="!bg-transparent !px-4 !py-2.5 !text-body text-muted hover:text-ink" onClick={onDone}>{t('onboarding.skip')}</Button>}
        <Button variant="primary" className="!px-5 !py-2.5 !text-body" onClick={last ? onDone : () => setReached(scene + 1)}>{t('onboarding.continue')}</Button>
      </footer>
    </div>
  );
}
