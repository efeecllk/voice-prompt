import { useState } from 'react';
import { ViewHeader } from '../ui';
import CloudSection from './CloudSection';
import EngineSection from './EngineSection';
import TypingSection from './TypingSection';
import GeneralSection from './GeneralSection';
import TerminalSection from './TerminalSection';
import AdvancedSection from './AdvancedSection';
import PromptLibrary, { LibraryKind } from './PromptLibrary';
import { t } from '../../i18n';

interface SettingsProps {
  showKey: boolean;
  onBack: () => void;
  onCommandsClick: () => void;
}

export default function Settings({ showKey, onBack, onCommandsClick }: SettingsProps) {
  const [advanced, setAdvanced] = useState(false);
  const [library, setLibrary] = useState<LibraryKind | null>(null);

  if (library) return <PromptLibrary kind={library} onBack={() => setLibrary(null)} />;

  return (
    <div className="flex h-full flex-col">
      <ViewHeader title={t('common.settings')} onBack={onBack} />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        <EngineSection />
        <CloudSection focusKey={showKey} />
        <TypingSection onCommandsClick={onCommandsClick} />
        <TerminalSection />
        <GeneralSection />
        <AdvancedSection open={advanced} onToggle={setAdvanced} onOpenLibrary={setLibrary} />
      </div>
    </div>
  );
}
