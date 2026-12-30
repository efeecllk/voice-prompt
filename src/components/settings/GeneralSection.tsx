import { useAppStore } from '../../stores/appStore';
import { useAutostart } from '../hooks';
import { Row, Section, Segmented, Toggle, shortcutKeys } from '../ui';

const SHORTCUTS = [
  'CommandOrControl+Shift+Space',
  'CommandOrControl+Alt+Space',
  'CommandOrControl+Shift+Period',
  'CommandOrControl+Alt+V',
];

const keySeparator = navigator.userAgent.includes('Mac') ? '\u2009' : '+';

export default function GeneralSection() {
  const { shortcut, setShortcut, theme, setTheme } = useAppStore();
  const [autostart, setAutostart] = useAutostart();

  return (
    <Section title="General">
      <div className="px-3 py-2.5">
        <p className="mb-2 text-body font-medium">Shortcut</p>
        <Segmented
          label="Shortcut"
          value={shortcut}
          onChange={setShortcut}
          options={SHORTCUTS.map((value) => ({ value, label: shortcutKeys(value).join(keySeparator) }))}
        />
      </div>
      <div className="px-3 py-2.5">
        <p className="mb-2 text-body font-medium">Appearance</p>
        <Segmented
          label="Appearance"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>
      <Row title="Launch at login">
        <Toggle label="Launch at login" checked={autostart} onChange={setAutostart} />
      </Row>
    </Section>
  );
}
