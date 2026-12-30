import { useEffect, useRef } from 'react';
import { useAppStore } from '../../stores/appStore';
import { ChevronIcon } from '../icons';
import { Row } from '../ui';
import ApiKeyField from './ApiKeyField';
import PromptSelect from './PromptSelect';
import type { LibraryKind } from './PromptLibrary';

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
    ['formats', 'Custom templates', 'Your own instructions for rewriting results', customOutputFormats.length],
    ['prompts', 'My prompts', 'Prompts you saved to copy later', customPrompts.length],
  ];

  return (
    <section ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className="mb-1.5 flex items-center gap-1.5 rounded px-1 text-label font-semibold text-muted transition-colors hover:text-ink"
      >
        Advanced
        <ChevronIcon size={11} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="divide-y divide-line rounded-xl bg-card">
          <ApiKeyField />
          <Row title="Prompt template" hint="Always uses OpenAI, even in on-device mode">
            <PromptSelect />
          </Row>
          {libraries.map(([kind, title, hint, count]) => (
            <button key={kind} type="button" onClick={() => onOpenLibrary(kind)} className="block w-full text-left last:rounded-b-xl transition-colors hover:bg-ink/[0.04]">
              <Row title={title} hint={hint}>
                <span className="text-label tabular-nums text-muted">{count}</span>
                <ChevronIcon size={12} className="-rotate-90 text-muted" />
              </Row>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
