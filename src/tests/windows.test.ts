import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {openSettingsWindow} from '../lib/windows';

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