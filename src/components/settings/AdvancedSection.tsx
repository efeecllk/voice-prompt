import { useEffect, useRef } from 'react';
import { useAppStore } from '../../stores/appStore';
import { ChevronIcon } from '../icons';
import { Row } from '../ui';
import PromptSelect from './PromptSelect';
import type { LibraryKind } from './PromptLibrary';
import { t } from '../../i18n';

interface AdvancedSectionProps {
  open: boolean;
  onToggle: (open: boolean) => void;
  onOpenLibrary: (kind: LibraryKind) => void;
}

export default function AdvancedSection({ open, onToggle, onOpenLibrary }: AdvancedSectionProps) {
  const { customOutputFormats, customPrompts } = useAppStore();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'start' });
  }, [open]);

  const libraries: [LibraryKind, string, string, number][] = [
    ['formats', t('advanced.templates'), t('advanced.templatesHint'), customOutputFormats.length],
    ['prompts', t('advanced.prompts'), t('advanced.promptsHint'), customPrompts.length],
  ];

  return (
    <section ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className="mb-1.5 flex items-center gap-1.5 rounded px-1 text-label font-semibold text-muted transition-colors hover:text-ink"
      >
        {t('advanced.title')}
        <ChevronIcon size={11} className={`transition-transform ${open ? '' : '-rotate-90 rtl:rotate-90'}`} />
      </button>
      {open && (
        <div className="divide-y divide-line rounded-xl bg-card">
          <Row title={t('advanced.template')} hint={t('advanced.templateHint')}>
            <PromptSelect />
          </Row>
          {libraries.map(([kind, title, hint, count]) => (
            <button key={kind} type="button" onClick={() => onOpenLibrary(kind)} className="block w-full text-start last:rounded-b-xl transition-colors hover:bg-ink/[0.04]">
              <Row title={title} hint={hint}>
                <span className="text-label tabular-nums text-muted">{count}</span>
                <ChevronIcon size={12} className="-rotate-90 text-muted rtl:rotate-90" />
              </Row>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
