import { Radio, RadioGroup } from '@headlessui/react';
import { useAppStore } from '../stores/appStore';
import { recommendedEngine, type Engine } from '../lib/engine';
import { isMac } from '../lib/platform';
import { useEngineInstall } from './useEngineInstall';
import { CheckIcon } from './icons';
import { t, type MessageKey } from '../i18n';

const ENGINES: { value: Engine; name: () => string; hint: MessageKey }[] = [
  { value: 'local', name: () => 'Apple', hint: 'engine.deviceHint' },
  { value: 'tinyasr', name: () => 'TinyASR', hint: 'engine.tinyasrHint' },
  { value: 'cloud', name: () => t('engine.cloud'), hint: 'engine.cloudHint' },
];

const OFFERED = ENGINES.filter(({ value }) => isMac || value !== 'local');

export default function EnginePicker() {
  const { engine, setEngine, appleSupported, isRecording, isProcessing } = useAppStore();
  const { progress, translationPending } = useEngineInstall();
  const recommended = recommendedEngine(appleSupported);

  return (
    <RadioGroup
      value={engine}
      onChange={setEngine}
      disabled={isRecording || isProcessing || progress !== null || translationPending}
      aria-label={t('engine.title')}
      className="space-y-1 p-1.5 data-[disabled]:opacity-50"
    >
      {OFFERED.map(({ value, name, hint }) => (
        <Radio
          key={value}
          value={value}
          className="group flex cursor-default items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-ink/[0.04] data-[checked]:bg-well"
        >
          <span className="mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full border border-muted/60 text-ground group-data-[checked]:border-ink group-data-[checked]:bg-ink">
            <CheckIcon size={10} className="opacity-0 group-data-[checked]:opacity-100" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-body font-medium">
              {name()}
              {value === recommended && <span className="text-label font-medium text-good">{t('engine.recommended')}</span>}
            </span>{' '}
            <span className="block text-label text-muted">{t(hint)}</span>
          </span>
        </Radio>
      ))}
    </RadioGroup>
  );
}
