import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import {DEFAULT_ACCENT_COLOR, SettingsProvider, STORAGE_KEY, useAppSettings} from '../lib/settings';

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
});
