import { t } from '../i18n';
import { PlusIcon } from './icons';

export default function PhraseList({ phrases, onRemove }: { phrases: string[]; onRemove: (phrase: string) => void }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {phrases.map((phrase) => (
        <li key={phrase} className="flex max-w-full items-center rounded-lg bg-ink/[0.07] ps-2.5 text-label font-medium">
          <span dir="auto" className="truncate">{phrase}</span>
          <button
            type="button"
            aria-label={t('commands.remove', { phrase })}
            title={t('commands.remove', { phrase })}
            onClick={() => onRemove(phrase)}
            className="grid h-7 w-7 flex-none place-items-center rounded-lg text-muted transition-colors hover:text-danger"
          >
            <PlusIcon size={13} className="rotate-45" />
          </button>
        </li>
      ))}
    </ul>
  );
}
