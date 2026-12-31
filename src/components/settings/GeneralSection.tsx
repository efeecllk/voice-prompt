import { useAppStore } from '../../stores/appStore';
import { useAutostart } from '../hooks';
import { Row, Section, Segmented, Toggle, shortcutKeys } from '../ui';
import { APP_LANGUAGES, SYSTEM, t } from '../../i18n';
import LanguageMenu from '../LanguageMenu';

const SHORTCUTS = [
  'CommandOrControl+Shift+Space',
  'CommandOrControl+Alt+Space',
  'CommandOrControl+Shift+Period',
  'CommandOrControl+Alt+V',
];

const keySeparator = navigator.userAgent.includes('Mac') ? '\u2009' : '+';

export default function GeneralSection() {
  const { shortcut, setShortcut, theme, setTheme, appLanguage, setAppLanguage } = useAppStore();
  const [autostart, setAutostart] = useAutostart();

  return (
    <Section title={t('general.title')}>
      <Row title={t('language.app')}>
        <LanguageMenu
          label={t('language.app')}
          value={appLanguage}
          first={{ code: SYSTEM, name: t('language.system') }}
          codes={APP_LANGUAGES}
          onChange={setAppLanguage}
        />
      </Row>
      <div className="px-3 py-2.5">
        <p className="mb-2 text-body font-medium">{t('general.shortcut')}</p>
        <Segmented
          label={t('general.shortcut')}
          value={shortcut}
          onChange={setShortcut}
          options={SHORTCUTS.map((value) => ({ value, label: <span dir="ltr">{shortcutKeys(value).join(keySeparator)}</span> }))}
        />
      </div>
      <div className="px-3 py-2.5">
        <p className="mb-2 text-body font-medium">{t('general.appearance')}</p>
        <Segmented
          label={t('general.appearance')}
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: t('general.system') },
            { value: 'light', label: t('general.light') },
            { value: 'dark', label: t('general.dark') },
          ]}
        />
      </div>
      <Row title={t('general.login')}>
        <Toggle label={t('general.login')} checked={autostart} onChange={setAutostart} />
      </Row>
    </Section>
  );
}
