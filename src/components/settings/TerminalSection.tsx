import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from '../../stores/appStore';
import { Row, Section, Toggle } from '../ui';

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
    <Section title="Terminal">
      <Row title="Send results to" hint="Used by the terminal button on each result">
        <select
          aria-label="Terminal"
          value={targetTerminal}
          onChange={(e) => setTargetTerminal(e.target.value)}
          className="h-7 max-w-[130px] flex-none rounded-lg bg-ink/[0.07] px-2 text-label font-medium"
        >
          <option value="">None</option>
          {terminals.map((t) => (
            <option key={t.id} value={t.id}>
              {t.running ? t.name : `${t.name} (closed)`}
            </option>
          ))}
        </select>
      </Row>
      <Row title="Send automatically" hint={typeAtCursor ? 'Only when Type at the cursor is off' : 'Paste every result into the terminal'}>
        <Toggle label="Send automatically" checked={autoPaste} onChange={setAutoPaste} />
      </Row>
      {autoPaste && (
        <Row title="Press Enter after pasting" hint="Runs the text without letting you check it first">
          <Toggle label="Press Enter after pasting" checked={autoSubmit} onChange={setAutoSubmit} />
        </Row>
      )}
    </Section>
  );
}
