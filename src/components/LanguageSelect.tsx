import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { SUPPORTED_LANGUAGES, useAppStore } from '../stores/appStore';
import { ChevronIcon, CheckIcon } from './icons';

export default function LanguageSelect({ onDisplay = false }: { onDisplay?: boolean }) {
  const { sourceLanguage, setSourceLanguage, isRecording, isProcessing } = useAppStore();
  const selected = SUPPORTED_LANGUAGES.find((l) => l.code === sourceLanguage) ?? SUPPORTED_LANGUAGES[0];
  const look = onDisplay
    ? 'text-display-muted hover:bg-display-raised hover:text-display-ink'
    : 'bg-ink/[0.07] text-ink hover:bg-ink/[0.12]';

  return (
    <Listbox value={sourceLanguage} onChange={setSourceLanguage} disabled={isRecording || isProcessing}>
      <ListboxButton
        aria-label={`Spoken language: ${selected.name}`}
        className={`flex h-7 flex-none items-center gap-1.5 rounded-lg px-2.5 text-label font-medium transition-colors ${look}`}
      >
        {selected.nativeName}
        <ChevronIcon size={11} />
      </ListboxButton>
      <ListboxOptions
        anchor={{ to: 'bottom end', gap: 4 }}
        className="z-50 max-h-64 w-52 overflow-auto rounded-xl bg-card p-1 text-ink shadow-xl ring-1 ring-ink/10 focus:outline-none"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <ListboxOption
            key={lang.code}
            value={lang.code}
            className="group flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 text-body data-[focus]:bg-ink/[0.07]"
          >
            <CheckIcon size={13} className="invisible flex-none group-data-[selected]:visible" />
            <span className="flex-1">{lang.nativeName}</span>
            {lang.name !== lang.nativeName && <span className="text-label text-muted">{lang.name}</span>}
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}
