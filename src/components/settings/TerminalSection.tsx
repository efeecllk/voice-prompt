import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from '../../stores/appStore';
import { Row, Section, Toggle } from '../ui';
import { t } from '../../i18n';

interface Terminal {
  id: string;
  name: string;
  running: boolean;
}

export default function TerminalSection() {
  const { targetTerminal, setTargetTerminal, autoPaste, setAutoPaste, autoSubmit, setAutoSubmit, typeAtCursor } = useAppStore();
  const [terminals, setTerminals] = useState<Terminal[]>([]);

  useEffect(() => {
    invoke<Terminal[]>('detect_terminals')
      .then((found) => {
        setTerminals(found);
        // Fall back to a running terminal when the chosen one is closed
        if (!found.some((t) => t.id === targetTerminal && t.running)) {
          const running = found.find((t) => t.running);
          if (running) setTargetTerminal(running.id);
        }
      })
      .catch(console.error);
  }, []);

  return (
    <Section title={t('terminal.title')}>
      <Row title={t('terminal.target')} hint={t('terminal.targetHint')}>
        <select
          aria-label={t('terminal.title')}
          value={targetTerminal}
          onChange={(e) => setTargetTerminal(e.target.value)}
          className="h-7 max-w-[130px] flex-none rounded-lg bg-ink/[0.07] px-2 text-label font-medium"
        >
          <option value="">{t('common.none')}</option>
          {terminals.map((terminal) => (
            <option key={terminal.id} value={terminal.id}>
              {terminal.running ? terminal.name : t('terminal.closed', { terminal: terminal.name })}
            </option>
          ))}
        </select>
      </Row>
      <Row title={t('terminal.auto')} hint={t(typeAtCursor ? 'terminal.autoOffHint' : 'terminal.autoHint')}>
        <Toggle label={t('terminal.auto')} checked={autoPaste} onChange={setAutoPaste} />
      </Row>
      {autoPaste && (
        <Row title={t('terminal.enter')} hint={t('terminal.enterHint')}>
          <Toggle label={t('terminal.enter')} checked={autoSubmit} onChange={setAutoSubmit} />
        </Row>
      )}
    </Section>
  );
}
