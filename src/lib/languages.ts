export const AUTO = 'auto';

export const SPOKEN_LANGUAGES = [
  ...['en', 'en-AU', 'en-CA', 'en-GB', 'en-IE', 'en-IN', 'en-NZ', 'en-SG', 'en-ZA'],
  ...['zh', 'zh-HK', 'zh-TW', 'yue'],
  ...['es', 'es-CL', 'es-MX', 'es-US', 'pt', 'pt-PT', 'fr', 'fr-BE', 'fr-CA', 'fr-CH', 'de', 'de-AT', 'de-CH', 'it', 'it-CH', 'nl', 'nl-BE'],
  ...['af', 'am', 'ar', 'as', 'az', 'ba', 'be', 'bg', 'bn', 'bo', 'br', 'bs', 'ca', 'cs', 'cy', 'da', 'el', 'et', 'eu', 'fa', 'fi', 'fo'],
  ...['gl', 'gu', 'ha', 'haw', 'he', 'hi', 'hr', 'ht', 'hu', 'hy', 'id', 'is', 'ja', 'jv', 'ka', 'kk', 'km', 'kn', 'ko', 'la', 'lb', 'ln', 'lo', 'lt', 'lv'],
  ...['mai', 'mg', 'mi', 'mk', 'ml', 'mn', 'mr', 'ms', 'mt', 'my', 'ne', 'nn', 'no', 'oc', 'or', 'pa', 'pl', 'ps', 'ro', 'ru'],
  ...['sa', 'sd', 'si', 'sk', 'sl', 'sn', 'so', 'sq', 'sr', 'su', 'sv', 'sw', 'ta', 'te', 'tg', 'th', 'tk', 'tl', 'tr', 'tt'],
  ...['uk', 'ur', 'uz', 'vi', 'yi', 'yo'],
];

const RENAMED: Record<string, string> = { nb: 'no', fil: 'tl', iw: 'he', in: 'id' };
const TRADITIONAL = ['TW', 'HK', 'MO'];

function parse(tag: string): Intl.Locale {
  try {
    return new Intl.Locale(tag);
  } catch {
    return new Intl.Locale('en');
  }
}

export function matchLanguage(tag: string, available: string[]): string {
  const { language, region, script } = parse(tag);
  const base = RENAMED[language] ?? language;
  const wanted = [`${base}-${region}`, base];
  if (base === 'yue') wanted.push('zh-TW');
  if (base === 'zh' && (script === 'Hant' || TRADITIONAL.includes(region ?? ''))) wanted.splice(1, 0, 'zh-TW');
  if (base === 'pt' && region && region !== 'BR') wanted.splice(1, 0, 'pt-PT');
  if (base === 'nn') wanted.push('no');
  return wanted.find((code) => available.includes(code)) ?? 'en';
}

export function systemLanguage(systemLocale: string = navigator.language): string {
  const { language } = parse(systemLocale);
  const match = matchLanguage(systemLocale, SPOKEN_LANGUAGES);
  return match === 'en' ? language : match;
}

const LOCALES: Record<string, string> = {
  ar: 'ar-SA', bn: 'bn-IN', ca: 'ca-ES', cs: 'cs-CZ', da: 'da-DK', de: 'de-DE', el: 'el-GR', en: 'en-US', es: 'es-ES', fi: 'fi-FI',
  fr: 'fr-FR', gu: 'gu-IN', he: 'he-IL', hi: 'hi-IN', hr: 'hr-HR', hu: 'hu-HU', id: 'id-ID', it: 'it-IT', ja: 'ja-JP', kn: 'kn-IN',
  ko: 'ko-KR', mai: 'mai-IN', ml: 'ml-IN', mr: 'mr-IN', ms: 'ms-MY', ne: 'ne-IN', nl: 'nl-NL', no: 'nb-NO', or: 'or-IN', pa: 'pa-IN',
  pl: 'pl-PL', pt: 'pt-BR', ro: 'ro-RO', ru: 'ru-RU', sk: 'sk-SK', sv: 'sv-SE', ta: 'ta-IN', te: 'te-IN', th: 'th-TH', tr: 'tr-TR',
  uk: 'uk-UA', ur: 'ur-IN', vi: 'vi-VN', yue: 'yue-CN', zh: 'zh-CN',
};

export function localeFor(language: string, systemLocale: string = navigator.language): string {
  if (language !== AUTO) return LOCALES[language] ?? language;
  return LOCALES[systemLocale] ?? systemLocale;
}

export const isEnglish = (language: string) => /^en\b/.test(language);

export const englishName = (language: string) =>
  new Intl.DisplayNames(['en'], { type: 'language' }).of(language) ?? language;
