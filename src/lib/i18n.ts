/// <reference types="vite/client" />
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {invoke, isTauri} from '@tauri-apps/api/core';

export type Language = string;

type LocaleValue = string | {[key: string]: LocaleValue};
type LocaleFile = Record<string, LocaleValue>;

const localeFiles = import.meta.glob<LocaleFile>('../locales/*/*.json', {
  eager: true,
  import: 'default',
});

const resources: Record<Language, Record<string, LocaleFile>> = {};

for (const [path, locale] of Object.entries(localeFiles)) {
  const match = path.match(/\/([^/]+)\/([^/]+)\.json$/);
  if (!match) continue;

  const [, language, namespace] = match;
  resources[language] ??= {};
  resources[language][namespace] = locale;
}

export const languageNames = Object.fromEntries(
  Object.entries(resources).flatMap(([code, locale]) => {
    const languageName = locale.common?.languageName;
    return typeof languageName === 'string' ? [[code, languageName] as const] : [];
  }),
) as Record<Language, string>;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    fallbackNS: 'common';
    resources: {
      'app-icon': typeof import('../locales/en/app-icon.json');
      'combine-pdfs': typeof import('../locales/en/combine-pdfs.json');
      'combine-video': typeof import('../locales/en/combine-video.json');
      common: typeof import('../locales/en/common.json');
      compress: typeof import('../locales/en/compress.json');
      convert: typeof import('../locales/en/convert.json');
      crop: typeof import('../locales/en/crop.json');
      'download-video': typeof import('../locales/en/download-video.json');
      'images-to-pdf': typeof import('../locales/en/images-to-pdf.json');
      'merge-audio': typeof import('../locales/en/merge-audio.json');
      notification: typeof import('../locales/en/notification.json');
      onboarding: typeof import('../locales/en/onboarding.json');
      'organize-pages': typeof import('../locales/en/organize-pages.json');
      'remove-background': typeof import('../locales/en/remove-background.json');
      'runtime-licenses': typeof import('../locales/en/runtime-licenses.json');
      settings: typeof import('../locales/en/settings.json');
      slideshow: typeof import('../locales/en/slideshow.json');
      'split-by-chapter': typeof import('../locales/en/split-by-chapter.json');
      'split-pdfs': typeof import('../locales/en/split-pdfs.json');
      vectorize: typeof import('../locales/en/vectorize.json');
    };
  }
}

function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem('biolaris-language');
    if (saved && saved in languageNames) return saved;
  } catch {
    // English is the default when local storage is unavailable.
  }
  return 'en';
}

function syncBackendLocale(language: Language) {
  if (!isTauri()) return;
  void invoke('set_backend_locale', {locale: language}).catch((error: unknown) => {
    console.error('Unable to synchronize the backend language:', error);
  });
}

i18n.use(initReactI18next);
const initialLanguage = getInitialLanguage();
document.documentElement.lang = initialLanguage;
void i18n.init({
  resources,
  lng: initialLanguage,
  fallbackLng: 'en',
  defaultNS: 'common',
  fallbackNS: 'common',
  interpolation: {escapeValue: false},
}).then(() => {
  document.documentElement.lang = i18n.resolvedLanguage ?? 'en';
  syncBackendLocale(i18n.resolvedLanguage ?? 'en');
});

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  syncBackendLocale(language);
  try {
    window.localStorage.setItem('biolaris-language', language);
  } catch {
    // The selected language still applies for the current session.
  }
});

export default i18n;
