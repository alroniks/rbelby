import ru from './locales/ru.json';
import be from './locales/be.json';
import en from './locales/en.json';

const ui = {
  ru,
  be,
  en,
};

export const languages = {
  ru: 'Русский',
  be: 'Беларуская',
  en: 'English',
} as const;

export type Locale = keyof typeof languages;
export type UiKey = keyof typeof ru;
export type Translator = (key: UiKey) => string;

export const defaultLang: Locale = 'ru';

export function getLangFromUrl(
  url: URL,
  originPathname: string | undefined
): Locale {
  const pathname = originPathname || url.pathname;
  const [, lang] = pathname.split('/');
  if (lang && lang in ui) return lang as Locale;
  return defaultLang;
}

export function useTranslations(lang: Locale): Translator {
  return function t(key: UiKey): string {
    return ui[lang][key] ?? ui[defaultLang][key] ?? key;
  };
}

export function useTranslatedPath(lang: Locale) {
  return function translatePath(path: string, targetLang?: string): string {
    const resolvedLang: Locale =
      targetLang && targetLang in languages ? (targetLang as Locale) : lang;
    if (/^(?:https?:|mailto:|tel:|#)/i.test(path)) return path;

    const hashIdx = path.indexOf('#');
    const hash = hashIdx >= 0 ? path.slice(hashIdx) : '';
    const beforeHash = hashIdx >= 0 ? path.slice(0, hashIdx) : path;
    const queryIdx = beforeHash.indexOf('?');
    const query = queryIdx >= 0 ? beforeHash.slice(queryIdx) : '';
    const rawPathname =
      queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;

    const normalizedPath = rawPathname.startsWith('/')
      ? rawPathname.slice(1)
      : rawPathname;
    const segments = normalizedPath.split('/').filter(Boolean);

    if (segments[0] && segments[0] in languages) {
      segments.shift();
    }

    const targetPath = '/' + segments.join('/');
    const localized =
      resolvedLang === defaultLang
        ? targetPath
        : `/${resolvedLang}${targetPath === '/' ? '' : targetPath}`;
    return `${localized}${query}${hash}`;
  };
}
