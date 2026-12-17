import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import {SettingsProvider, useAppSettings} from '../providers/SettingsProvider';
import {applyAppSettings, DEFAULT_ACCENT_COLOR, loadAppSettings, STORAGE_KEY} from '../lib/settings';

function AccentColorProbe() {
  const {settings, updateSettings} = useAppSettings();
  return (
    <button
      type="button"
      onClick={() => updateSettings((current) => ({
        ...current,
        general: {...current.general, accentColor: '#ffff00'},
      }))}
    >
      {settings.general.accentColor}
    </button>
  );
}

describe('accent color settings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.style.cssText = '';
  });

  it('persists custom colors and applies contrast-aware CSS variables', () => {
    render(
      <SettingsProvider>
        <AccentColorProbe />
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole('button', {name: DEFAULT_ACCENT_COLOR}));

    const savedSettings = window.localStorage.getItem(STORAGE_KEY);
    expect(savedSettings).not.toBeNull();
    if (!savedSettings) return;
    expect(JSON.parse(savedSettings).general.accentColor).toBe('#ffff00');
    expect(document.documentElement.style.getPropertyValue('--accent-color')).toBe('#ffff00');
    expect(document.documentElement.style.getPropertyValue('--accent-rgb')).toBe('255, 255, 0');
    expect(document.documentElement.style.getPropertyValue('--accent-text')).toBe('#111113');
  });

  it('defaults to following the system language and retains legacy language selections', () => {
    expect(loadAppSettings().general.language).toBe('system');

    window.localStorage.setItem('buvexa-language', 'it');
    expect(loadAppSettings().general.language).toBe('it');
  });

  it('updates the theme immediately and provides a contrast-safe accent for light surfaces', () => {
    const settings = loadAppSettings();
    settings.general.theme = 'light';
    settings.general.accentColor = '#ffff00';

    applyAppSettings(settings);

    expect(document.documentElement.dataset.theme).toBe('light');
    const [red = 'ff', green = 'ff', blue = 'ff'] = document.documentElement.style
      .getPropertyValue('--accent-link').slice(1).match(/.{2}/g) ?? [];
    const linearChannel = (hex: string) => {
      const channel = Number.parseInt(hex, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const linkLuminance = 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
    expect(1.05 / (linkLuminance + 0.05)).toBeGreaterThanOrEqual(4.5);

    settings.general.theme = 'dark';
    applyAppSettings(settings);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--accent-text')).toBe('#111113');
  });
});
