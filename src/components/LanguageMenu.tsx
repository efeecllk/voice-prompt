import { useState } from 'react';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { englishLanguageName, languageName, nativeName, t, useAppLanguage } from '../i18n';
import { ChevronIcon, CheckIcon } from './icons';

interface LanguageMenuProps {
  label: string;
  value: string;
  first: { code: string; name: string; language?: string };
  codes: string[];
  onChange: (code: string) => void;
  disabled?: boolean;
  onDisplay?: boolean;
}

const simplify = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export default function LanguageMenu({ label, value, first, codes, onChange, disabled, onDisplay }: LanguageMenuProps) {
  const [query, setQuery] = useState('');
  const appLanguage = useAppLanguage();
  const firstName = first.language ? `${first.name} (${languageName(first.language)})` : first.name;
  const nameOf = (code: string) => (code === first.code ? firstName : languageName(code));
  const look = onDisplay
    ? 'text-display-muted hover:bg-display-raised hover:text-display-ink'
    : 'bg-ink/[0.07] text-ink hover:bg-ink/[0.12]';

  const matching = () => {
    const wanted = simplify(query.trim());
    const sorted = [...codes].sort((a, b) => languageName(a).localeCompare(languageName(b), appLanguage));
    return [first.code, ...sorted].filter(
      (code) =>
        !wanted ||
        code === wanted ||
        [nameOf(code), ...(code === first.code ? [] : [nativeName(code), englishLanguageName(code)])].some((name) => simplify(name).includes(wanted))
    );
  };

  return (
    <Popover className="flex min-w-0 flex-none">
      <PopoverButton
        aria-label={`${label}: ${nameOf(value)}`}
        disabled={disabled}
        onClick={() => setQuery('')}
        className={`flex h-7 max-w-[170px] items-center gap-1.5 rounded-lg px-2.5 text-label font-medium transition-colors disabled:opacity-45 ${look}`}
      >
        <span className="truncate">{value !== first.code ? nativeName(value) : first.language ? nativeName(first.language) : first.name}</span>
        <ChevronIcon size={11} className="flex-none" />
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: 'bottom end', gap: 4, padding: 8 }}
        className="z-50 flex !max-h-72 w-64 flex-col rounded-xl bg-card p-1 text-ink shadow-xl ring-1 ring-ink/10 focus:outline-none"
      >
        {({ close }) => {
          const shown = matching();
          return (
            <Combobox
              value={value}
              onChange={(code) => {
                if (!code) return;
                onChange(code);
                close();
              }}
            >
              <ComboboxInput
                autoFocus
                displayValue={() => ''}
                aria-label={t('common.search')}
                placeholder={t('common.search')}
                onChange={(e) => setQuery(e.target.value)}
                className="mb-1 h-8 w-full flex-none rounded-lg bg-well px-2.5 text-body placeholder:text-muted"
              />
              <ComboboxOptions static className="min-h-0 flex-1 overflow-y-auto focus:outline-none">
                {shown.map((code) => {
                  const native = code === first.code ? first.name : nativeName(code);
                  const name = code === first.code && first.language ? languageName(first.language) : nameOf(code);
                  return (
                    <ComboboxOption
                      key={code}
                      value={code}
                      className="group flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 text-body data-[focus]:bg-ink/[0.07]"
                    >
                      <CheckIcon size={13} className="invisible flex-none group-data-[selected]:visible" />
                      <span className="min-w-0 flex-1 truncate">{native}</span>
                      {name !== native && <span className="max-w-[50%] flex-none truncate text-label text-muted">{name}</span>}
                    </ComboboxOption>
                  );
                })}
              </ComboboxOptions>
              {shown.length === 0 && <p className="px-2 py-1.5 text-body text-muted">{t('common.noMatches')}</p>}
            </Combobox>
          );
        }}
      </PopoverPanel>
    </Popover>
  );
}
