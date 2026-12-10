import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faBell, faGear, faLanguage, faMoon, faPalette, faPlayCircle, faRocket} from '@fortawesome/free-solid-svg-icons';
import {isTauri} from '@tauri-apps/api/core';
import {useTranslation} from 'react-i18next';
import {languageNames} from '@/lib/i18n';
import {DEFAULT_ACCENT_COLOR, type AppSettings, type ThemePreference} from '@/lib/settings';
import {useUpdater} from '@/lib/updater';
import {accentPresets, matchesSearch, settingsCardClass} from '../utils';
import {CardHeading, SelectControl} from './SettingsControls';

type GeneralSettingsProps = {
  settings: AppSettings;
  searchQuery: string;
  autostartAvailable: boolean;
  autostartBusy: boolean;
  autostartError: string;
  onboardingLaunchError: boolean;
  onRestartOnboarding: () => Promise<void>;
  onLanguageChange: (language: string) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onAccentColorChange: (color: string) => void;
  onAutoRenameOutputsChange: (enabled: boolean) => void;
  onDesktopNotificationsChange: (enabled: boolean) => void;
  onAutostartChange: (enabled: boolean) => void;
  onUpdateSettings: (patch: Partial<AppSettings['general']>) => void;
};

export function GeneralSettings({settings, searchQuery, autostartAvailable, autostartBusy, autostartError, onboardingLaunchError, onRestartOnboarding, onLanguageChange, onThemeChange, onAccentColorChange, onAutoRenameOutputsChange, onDesktopNotificationsChange, onAutostartChange, onUpdateSettings}: Readonly<GeneralSettingsProps>) {
  const {t} = useTranslation('settings');
  const updater = useUpdater();
  const languageOptions = Object.entries(languageNames).sort(([codeA, nameA], [codeB, nameB]) => {
    if (codeA === 'en') return -1;
    if (codeB === 'en') return 1;
    return nameA.localeCompare(nameB);
  });

  return (
    <div className="space-y-4">
      {matchesSearch(searchQuery, t('language'), t('settingsLanguageDescription')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={faLanguage} title={t('language')} description={t('settingsLanguageDescription')} color="text-blue-400" compact />
          <div className="w-full sm:w-48">
            <SelectControl value={settings.general.language} onChange={(event) => onLanguageChange(event.target.value)} aria-label={t('language')}>
              {languageOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </SelectControl>
          </div>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsTheme'), t('settingsThemeDescription'), t('themeSystem'), t('themeLight'), t('themeDark')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={faMoon} title={t('settingsTheme')} description={t('settingsThemeDescription')} color="text-indigo-400" compact />
          <div role="group" aria-label={t('settingsTheme')} className="flex w-fit rounded-lg bg-zinc-800/80 p-1">
            {([
              ['system', t('themeSystem')],
              ['light', t('themeLight')],
              ['dark', t('themeDark')],
            ] as const).map(([theme, label]) => (
              <button key={theme} type="button" aria-pressed={settings.general.theme === theme} onClick={() => onThemeChange(theme)} className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${settings.general.theme === theme ? 'accent-fill shadow-sm' : 'text-zinc-400 hover:text-zinc-100'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsAccentColor'), t('settingsAccentColorDescription'), t('settingsAccentColorReset')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={faPalette} title={t('settingsAccentColor')} description={t('settingsAccentColorDescription')} color="text-blue-400" compact />
          <div className="flex items-center gap-4">
            <div role="group" aria-label={t('settingsAccentColor')} className="flex items-center gap-3">
              {accentPresets.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={t('settingsAccentColorPreset', {color})}
                  aria-pressed={settings.general.accentColor === color}
                  onClick={() => onAccentColorChange(color)}
                  className={`h-6 w-6 rounded-full border border-white/20 transition hover:scale-110 ${settings.general.accentColor === color ? 'accent-color-selected ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`}
                  style={{backgroundColor: color}}
                />
              ))}
              <label className={`accent-picker-swatch relative grid h-6 w-6 cursor-pointer place-items-center rounded-full border border-white/30 transition hover:scale-110 ${!accentPresets.includes(settings.general.accentColor) ? 'accent-color-selected ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`}>
                <FontAwesomeIcon icon={faPalette} className="pointer-events-none text-[10px] text-white drop-shadow" aria-hidden="true" />
                <input
                  type="color"
                  value={settings.general.accentColor}
                  aria-label={t('settingsAccentColorCustom')}
                  onChange={(event) => onAccentColorChange(event.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => onAccentColorChange(DEFAULT_ACCENT_COLOR)}
              disabled={settings.general.accentColor === DEFAULT_ACCENT_COLOR}
              className="text-xs text-zinc-400 underline-offset-2 transition hover:text-zinc-200 hover:underline disabled:cursor-default disabled:no-underline disabled:opacity-40"
            >
              {t('settingsAccentColorReset')}
            </button>
          </div>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsAutoRenameOutputs'), t('settingsAutoRenameOutputsDescription')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <CardHeading icon={faGear} title={t('settingsAutoRenameOutputs')} description={t('settingsAutoRenameOutputsDescription')} color="text-blue-400" compact />
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.general.autoRenameOutputs}
            aria-label={t('settingsAutoRenameOutputs')}
            onClick={() => onAutoRenameOutputsChange(!settings.general.autoRenameOutputs)}
            className={`relative h-7 w-12 rounded-full transition ${settings.general.autoRenameOutputs ? 'bg-blue-500' : 'bg-zinc-700'}`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.autoRenameOutputs ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsDesktopNotifications'), t('settingsDesktopNotificationsDescription')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={faBell} title={t('settingsDesktopNotifications')} description={t('settingsDesktopNotificationsDescription')} color="text-amber-400" compact />
          <button
            type="button"
            role="switch"
            aria-checked={settings.general.desktopNotifications}
            aria-label={t('settingsDesktopNotifications')}
            disabled={!isTauri()}
            onClick={() => onDesktopNotificationsChange(!settings.general.desktopNotifications)}
            className={`relative h-7 w-12 rounded-full transition ${settings.general.desktopNotifications ? 'bg-blue-500' : 'bg-zinc-700'} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.desktopNotifications ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
        {!isTauri() && <p className="mt-3 text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
      </section>}

      {matchesSearch(searchQuery, t('settingsLaunchAtStartup'), t('settingsLaunchAtStartupDescription')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-orange-400"><FontAwesomeIcon icon={faRocket} /></span>
            <div><h3 className="text-sm font-semibold">{t('settingsLaunchAtStartup')}</h3><p className="mt-1 text-xs text-zinc-500">{t('settingsLaunchAtStartupDescription')}</p></div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.general.launchAtStartup}
            aria-label={t('settingsLaunchAtStartup')}
            disabled={!autostartAvailable || autostartBusy}
            onClick={() => onAutostartChange(!settings.general.launchAtStartup)}
            className={`relative h-7 w-12 rounded-full transition ${settings.general.launchAtStartup ? 'bg-blue-500' : 'bg-zinc-700'} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.launchAtStartup ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
        {!autostartAvailable && <p className="mt-3 text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
        {autostartError && <p className="mt-3 text-xs text-red-400">{t('settingsAutostartError', {error: autostartError})}</p>}
      </section>}

      {matchesSearch(searchQuery, t('settingsOnboarding'), t('settingsOnboardingDescription'), t('settingsRestartOnboarding')) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-emerald-400"><FontAwesomeIcon icon={faPlayCircle} /></span>
            <div><h3 className="text-sm font-semibold">{t('settingsOnboarding')}</h3><p className="text-xs text-zinc-500">{t('settingsOnboardingDescription')}</p></div>
          </div>
          <button
            type="button"
            onClick={() => void onRestartOnboarding()}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            {t('settingsRestartOnboarding')}
          </button>
        </div>
        {onboardingLaunchError && <p className="mt-3 text-xs text-red-400" role="alert">{t('settingsRestartOnboardingError')}</p>}
      </section>}

      {(matchesSearch(searchQuery, t('settingsUpdates'), t('settingsUpdatesDescription'), t('settingsCheckUpdates'), t('settingsCheckingUpdates'), t('settingsUpToDate')) || matchesSearch(searchQuery, t('settingsAutomaticUpdates'), t('settingsAutomaticUpdatesDescription'), t('settingsUpdateFrequency'), t('settingsEveryFiveMinutes'), t('settingsEveryDay'), t('settingsEveryWeek'))) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          {matchesSearch(searchQuery, t('settingsUpdates'), t('settingsUpdatesDescription'), t('settingsCheckUpdates'), t('settingsCheckingUpdates'), t('settingsUpToDate')) && <div className="min-w-0 flex-1">
            <CardHeading icon={faGear} title={t('settingsUpdates')} description={t('settingsUpdatesDescription')} color="text-blue-400" compact />
          </div>}
          {matchesSearch(searchQuery, t('settingsUpdates'), t('settingsUpdatesDescription'), t('settingsCheckUpdates'), t('settingsCheckingUpdates'), t('settingsUpToDate')) && <button
            type="button"
            onClick={() => void updater.checkForUpdates(true)}
            disabled={!isTauri() || updater.stage === 'checking'}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updater.stage === 'checking' ? t('settingsCheckingUpdates') : t('settingsCheckUpdates')}
          </button>}
        </div>
        {matchesSearch(searchQuery, t('settingsAutomaticUpdates'), t('settingsAutomaticUpdatesDescription'), t('settingsUpdateFrequency'), t('settingsEveryFiveMinutes'), t('settingsEveryDay'), t('settingsEveryWeek')) && <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
            <CardHeading icon={faGear} title={t('settingsAutomaticUpdates')} description={t('settingsAutomaticUpdatesDescription')} color="text-blue-400" compact />
            <button
              type="button"
              role="switch"
              aria-checked={settings.general.automaticUpdates}
              aria-label={t('settingsAutomaticUpdates')}
              disabled={!isTauri()}
              onClick={() => onUpdateSettings({automaticUpdates: !settings.general.automaticUpdates})}
              className={`relative h-7 w-12 rounded-full transition ${settings.general.automaticUpdates ? 'bg-blue-500' : 'bg-zinc-700'} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.automaticUpdates ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          <label className="mt-4 block max-w-sm text-sm font-medium" htmlFor="update-check-interval">
            {t('settingsUpdateFrequency')}
            <SelectControl
              id="update-check-interval"
              value={settings.general.updateCheckInterval}
              onChange={(event) => onUpdateSettings({updateCheckInterval: event.target.value as AppSettings['general']['updateCheckInterval']})}
              disabled={!isTauri() || !settings.general.automaticUpdates}
            >
              <option value="5m">{t('settingsEveryFiveMinutes')}</option>
              <option value="daily">{t('settingsEveryDay')}</option>
              <option value="weekly">{t('settingsEveryWeek')}</option>
            </SelectControl>
          </label>
        </>}
        {!isTauri() && <p className="mt-3 text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
        {updater.stage === 'downloading' && (
          <div className="mt-4 rounded-lg bg-zinc-800/70 p-3 text-xs text-zinc-300" role="status" aria-live="polite">
            <p>{t('updateBackgroundProgress', {
              progress: updater.progress.toFixed(0),
              downloaded: (updater.downloadedBytes / (1024 * 1024)).toFixed(1),
              total: updater.totalBytes ? (updater.totalBytes / (1024 * 1024)).toFixed(1) : '—',
              speed: (updater.downloadSpeed / (1024 * 1024)).toFixed(1),
            })}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-700">
              <div className="h-full rounded-full bg-blue-500" style={{width: `${updater.progress}%`}} />
            </div>
          </div>
        )}
        {updater.stage === 'ready' && <p className="mt-3 text-xs text-emerald-300" role="status">{t('updateReady')}</p>}
        {updater.stage === 'installed' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-emerald-300" role="status">{t('updateInstalled')}</p>
            <button type="button" onClick={() => void updater.installUpdate(true)} className="rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-400">{t('updateRelaunchInstall')}</button>
          </div>
        )}
        {updater.result === 'up-to-date' && <p className="mt-3 text-xs text-emerald-300" role="status">{t('settingsUpToDate')}</p>}
        {updater.error && <p className="mt-3 text-xs text-red-400" role="alert">{t('settingsUpdateCheckError', {error: updater.error})}</p>}
      </section>}
    </div>
  );
}