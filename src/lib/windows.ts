import {invoke, isTauri} from '@tauri-apps/api/core';

const openSettingsWindow = async () => {
  if (!isTauri()) {
    window.open('/?window=settings', 'buvexa-settings', 'popup,width=920,height=760');
    return;
  }

  try {
    await invoke('open_settings_window');
  } catch {
    // Rust logs settings window failures; the user will notice if it doesn't open.
  }
};

const openRuntimeLicensesWindow = async () => {
  if (!isTauri()) {
    window.open('/licenses?window=licenses', 'buvexa-runtime-licenses', 'popup,width=900,height=700');
    return;
  }

  await invoke('open_runtime_licenses_window');
};

const startOnboardingFromSettings = async () => {
  if (!isTauri()) {
    if (window.opener) {
      window.opener.postMessage('buvexa-start-onboarding', window.location.origin);
      window.close();
    } else {
      window.location.href = '/?onboarding=1';
    }
    return;
  }

  await invoke('start_onboarding');
};

export {
  openSettingsWindow,
  openRuntimeLicensesWindow,
  startOnboardingFromSettings,
}
