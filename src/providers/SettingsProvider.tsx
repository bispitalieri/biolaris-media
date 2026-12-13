import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode} from 'react';
import {applyAppSettings} from '@/lib/settings/appearance';
import {loadAppSettings, saveAppSettings, STORAGE_KEY} from '@/lib/settings/storage';
import type {AppSettings} from '@/lib/settings/model';

type SettingsContextValue = {
  settings: AppSettings;
  updateSettings: (update: (current: AppSettings) => AppSettings) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({children}: Readonly<{children: ReactNode}>) {
  const [settings, setSettings] = useState(loadAppSettings);

  useLayoutEffect(() => {
    applyAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setSettings(loadAppSettings());
    };
    window.addEventListener('storage', onStorage);

    const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystemThemeChange = () => {
      const current = loadAppSettings();
      if (current.general.theme === 'system') applyAppSettings(current);
    };
    mediaQuery?.addEventListener('change', onSystemThemeChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      mediaQuery?.removeEventListener('change', onSystemThemeChange);
    };
  }, []);

  const updateSettings = useCallback((update: (current: AppSettings) => AppSettings) => {
    const next = update(loadAppSettings());
    saveAppSettings(next);
    setSettings(next);
  }, []);

  const value = useMemo(() => ({settings, updateSettings}), [settings, updateSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useAppSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useAppSettings deve essere usato dentro SettingsProvider');
  return context;
}