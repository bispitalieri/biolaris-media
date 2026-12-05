import {invoke, isTauri} from '@tauri-apps/api/core';

const openSettingsWindow = async () => {
  if (!isTauri()) {
    window.open('/?window=settings', 'biolaris-settings', 'popup,width=920,height=760');
    return;
  }

  try {
    await invoke('open_settings_window');
  } catch {
    // Rust logs settings window failures; the user will notice if it doesn't open.
  }
};

export {
  openSettingsWindow
}
