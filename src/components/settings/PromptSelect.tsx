import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { PROMPT_TEMPLATES } from '../../prompts';
import { useAppStore } from '../../stores/appStore';
import { ChevronIcon, CheckIcon } from '../icons';
import { t } from '../../i18n';

export default function PromptSelect() {
  const { outputPrompt, setOutputPrompt, customOutputFormats } = useAppStore();
  const templates = [
    { id: 'default-translation', name: t('common.none'), description: t('advanced.noTemplate') },
    ...PROMPT_TEMPLATES.slice(1).map(({ id, name }) => ({ id, name, description: t('advanced.ralph') })),
    ...customOutputFormats.map(({ id, name, description, icon }) => ({ id, name: `${icon} ${name}`, description })),
  ];
  const selected = templates.find(({ id }) => id === outputPrompt) ?? templates[0];

  return (
    <Listbox value={selected.id} onChange={setOutputPrompt}>
      <ListboxButton
        aria-label={`${t('advanced.template')}: ${selected.name}`}
        className="flex h-7 max-w-[150px] flex-none items-center gap-1.5 rounded-lg bg-ink/[0.07] px-2.5 text-label font-medium transition-colors hover:bg-ink/[0.12]"
      >
        <span className="truncate">{selected.name}</span>
        <ChevronIcon size={11} className="flex-none" />
      </ListboxButton>
      <ListboxOptions
        anchor={{ to: 'bottom end', gap: 4, padding: 8 }}
        className="z-50 max-h-64 w-72 overflow-auto rounded-xl bg-card p-1 text-ink shadow-xl ring-1 ring-ink/10 focus:outline-none"
      >
        {templates.map(({ id, name, description }) => (
          <ListboxOption key={id} value={id} className="group flex cursor-default gap-2 rounded-lg px-2 py-1.5 data-[focus]:bg-ink/[0.07]">
            <CheckIcon size={13} className="invisible mt-[3px] flex-none group-data-[selected]:visible" />
            <span className="min-w-0">
              <span className="block text-body font-medium">{name}</span>
              <span className="block text-label text-muted">{description}</span>
            </span>
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}
