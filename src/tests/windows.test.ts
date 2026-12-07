import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {openRuntimeLicensesWindow, openSettingsWindow, startOnboardingFromSettings} from '../lib/windows';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
}));

describe('openSettingsWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('invokes the Rust command in Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(true);

    await openSettingsWindow();

    expect(invoke).toHaveBeenCalledWith('open_settings_window');
  });

  it('opens a browser popup outside Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    await openSettingsWindow();

    expect(open).toHaveBeenCalledWith('/?window=settings', 'biolaris-settings', 'popup,width=920,height=760');
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('openRuntimeLicensesWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('invokes the Rust command in Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(true);

    await openRuntimeLicensesWindow();

    expect(invoke).toHaveBeenCalledWith('open_runtime_licenses_window');
  });

  it('opens the licenses route in a browser popup outside Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    await openRuntimeLicensesWindow();

    expect(open).toHaveBeenCalledWith('/licenses?window=licenses', 'biolaris-runtime-licenses', 'popup,width=900,height=700');
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('startOnboardingFromSettings', () => {
  const originalOpener = Object.getOwnPropertyDescriptor(window, 'opener');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalOpener) Object.defineProperty(window, 'opener', originalOpener);
    else Reflect.deleteProperty(window, 'opener');
  });

  it('invokes the Rust command in Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(true);

    await startOnboardingFromSettings();

    expect(invoke).toHaveBeenCalledWith('start_onboarding');
  });

  it('notifies the opener and closes the settings popup in a browser', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const postMessage = vi.fn();
    Object.defineProperty(window, 'opener', {configurable: true, value: {postMessage}});
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});

    await startOnboardingFromSettings();

    expect(postMessage).toHaveBeenCalledWith('biolaris-start-onboarding', window.location.origin);
    expect(close).toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
});