import {waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {isTauri} from '@tauri-apps/api/core';
import {locale} from '@tauri-apps/plugin-os';
import i18n, {applyLanguagePreference, resolveSystemLanguage, resolveSystemLanguageWithFallback} from '../lib/i18n';

const osApi = vi.hoisted(() => ({locale: vi.fn()}));
const tauriApi = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue(undefined),
  isTauri: vi.fn(() => false),
}));

vi.mock('@tauri-apps/plugin-os', () => osApi);
vi.mock('@tauri-apps/api/core', () => tauriApi);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
});

describe('system language resolution', () => {
  it('uses the first supported language from the system preferences', () => {
    expect(resolveSystemLanguage(['pt-BR', 'fr-CA', 'it-IT'])).toBe('fr');
  });

  it('falls back to English when the system languages are unsupported', () => {
    expect(resolveSystemLanguage(['pt-BR', 'ja-JP'])).toBe('en');
  });

  it('prefers the operating system locale when it is supported', () => {
    expect(resolveSystemLanguageWithFallback('it-IT', ['fr-FR'])).toBe('it');
  });

  it('uses browser preferences when the operating system locale is unavailable or unsupported', () => {
    expect(resolveSystemLanguageWithFallback(null, ['fr-FR'])).toBe('fr');
    expect(resolveSystemLanguageWithFallback('pt-BR', ['fr-FR'])).toBe('fr');
  });

  it('falls back to English when neither source has a supported language', () => {
    expect(resolveSystemLanguageWithFallback('pt-BR', ['ja-JP'])).toBe('en');
  });

  it('applies the locale returned by the Tauri OS plugin', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(locale).mockResolvedValue('de-DE');

    applyLanguagePreference('system');

    await waitFor(() => expect(i18n.resolvedLanguage).toBe('de'));
    expect(locale).toHaveBeenCalled();
  });

  it('does not replace a manual language with a late OS locale response', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    let resolveLocale: (value: string | null) => void = () => {};
    vi.mocked(locale).mockReturnValue(new Promise((resolve) => {
      resolveLocale = resolve;
    }));

    applyLanguagePreference('system');
    applyLanguagePreference('fr');
    resolveLocale('de-DE');

    await waitFor(() => expect(i18n.resolvedLanguage).toBe('fr'));
  });
});