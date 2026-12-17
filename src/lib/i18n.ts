/// <reference types="vite/client" />
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {locale as getSystemLocale} from '@tauri-apps/plugin-os';

type LocaleValue = string | {[key: string]: LocaleValue};
type LocaleFile = Record<string, LocaleValue>;

const localeFiles = import.meta.glob<LocaleFile>('../locales/*/*.json', {
  eager: true,
  import: 'default',
});

const resources: Record<string, Record<string, LocaleFile>> = {};

for (const [path, locale] of Object.entries(localeFiles)) {
  const match = /\/([^/]+)\/([^/]+)\.json$/.exec(path);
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
) as Record<string, string>;

export const SYSTEM_LANGUAGE = 'system';

function isAvailableLanguage(language: string): boolean {
  return Object.prototype.hasOwnProperty.call(languageNames, language);
}

export function resolveSystemLanguage(preferredLanguages: readonly string[] = getSystemLanguages()): string {
  for (const locale of preferredLanguages) {
    const language = resolveLocaleLanguage(locale);
    if (language) return language;
  }
  return 'en';
}

function resolveLocaleLanguage(locale: string): string | undefined {
  const language = locale.trim().replace('_', '-').split('-')[0]?.toLowerCase();
  return language && isAvailableLanguage(language) ? language : undefined;
}

export function resolveSystemLanguageWithFallback(
  systemLocale: string | null | undefined,
  preferredLanguages: readonly string[] = getSystemLanguages(),
): string {
  const systemLanguage = systemLocale ? resolveLocaleLanguage(systemLocale) : undefined;
  return systemLanguage ?? resolveSystemLanguage(preferredLanguages);
}

function getSystemLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages.length > 0 ? navigator.languages : [navigator.language];
}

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

function getInitialLanguagePreference(): string {
  try {
    const savedSettings = window.localStorage.getItem('buvexa-settings');
    if (savedSettings) {
      const parsed: unknown = JSON.parse(savedSettings);
      if (typeof parsed === 'object' && parsed !== null && 'general' in parsed) {
        const general = parsed.general;
        if (typeof general === 'object' && general !== null && 'language' in general) {
          const language = general.language;
          if (typeof language === 'string' && (language === SYSTEM_LANGUAGE || isAvailableLanguage(language))) {
            return language;
          }
        }
      }
    }
  } catch {
    // Continue with the legacy preference when settings are unavailable.
  }
  try {
    const saved = window.localStorage.getItem('buvexa-language');
    if (saved && isAvailableLanguage(saved)) return saved;
  } catch {
    // Follow the system when local storage is unavailable.
  }
  return SYSTEM_LANGUAGE;
}

function resolveLanguagePreference(preference: string): string {
  return preference === SYSTEM_LANGUAGE
    ? resolveSystemLanguage()
    : isAvailableLanguage(preference) ? preference : 'en';
}

function syncBackendLocale(language: string) {
  if (!isTauri()) return;
  void invoke('set_backend_locale', {locale: language}).catch((error: unknown) => {
    console.error('Unable to synchronize the backend language:', error);
  });
}

i18n.use(initReactI18next);
let languagePreference = getInitialLanguagePreference();
let systemLanguageRequest = 0;
const initialLanguage = resolveLanguagePreference(languagePreference);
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
  void refreshSystemLanguage();
});

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  syncBackendLocale(language);
  if (languagePreference !== SYSTEM_LANGUAGE) {
    try {
      window.localStorage.setItem('buvexa-language', language);
    } catch {
      // The selected language still applies for the current session.
    }
  }
});

export function applyLanguagePreference(preference: string) {
  languagePreference = preference === SYSTEM_LANGUAGE || isAvailableLanguage(preference)
    ? preference
    : SYSTEM_LANGUAGE;
  const language = resolveLanguagePreference(languagePreference);
  if (i18n.resolvedLanguage !== language) void i18n.changeLanguage(language);
  if (languagePreference === SYSTEM_LANGUAGE) {
    void refreshSystemLanguage();
  } else {
    systemLanguageRequest += 1;
  }
}

async function refreshSystemLanguage() {
  if (!isTauri() || languagePreference !== SYSTEM_LANGUAGE) return;

  const request = ++systemLanguageRequest;
  try {
    const systemLocale = await getSystemLocale();
    if (request !== systemLanguageRequest || languagePreference !== SYSTEM_LANGUAGE) return;

    const language = resolveSystemLanguageWithFallback(systemLocale);
    if (i18n.resolvedLanguage !== language) await i18n.changeLanguage(language);
  } catch {
    if (request !== systemLanguageRequest || languagePreference !== SYSTEM_LANGUAGE) return;

    const language = resolveSystemLanguage();
    if (i18n.resolvedLanguage !== language) await i18n.changeLanguage(language);
  }
}

window.addEventListener('languagechange', () => {
  if (languagePreference === SYSTEM_LANGUAGE) applyLanguagePreference(SYSTEM_LANGUAGE);
});

export default i18n;
