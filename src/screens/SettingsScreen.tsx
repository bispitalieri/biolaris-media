import {useCallback, useEffect, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faCheck, faFilePdf, faGear, faImage, faKeyboard, faLanguage, faMoon, faMusic, faPlayCircle, faRocket, faVideo, faXmark} from '@fortawesome/free-solid-svg-icons';
import {disable, enable, isEnabled} from '@tauri-apps/plugin-autostart';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {useTranslation} from 'react-i18next';
import {languageNames} from '../lib/i18n';
import {MEDIA_FORMATS, type AppSettings, type MediaCategory, type ThemePreference, useAppSettings} from '../lib/settings';
import {useUpdater} from '../lib/updater';

type SettingsTab = 'general' | 'shortcuts' | MediaCategory;
type RuntimeLicenseEntry = {name: string; author: string; license: string; dependencyOf?: string};

type RuntimeLicenseRow = {entry: RuntimeLicenseEntry; depth: number};

function buildRuntimeLicenseRows(entries: RuntimeLicenseEntry[]): RuntimeLicenseRow[] {
  const entriesByParent = new Map<string, RuntimeLicenseEntry[]>();
  const entriesByName = new Set(entries.map((entry) => entry.name));
  for (const entry of entries) {
    if (!entry.dependencyOf) continue;
    const siblings = entriesByParent.get(entry.dependencyOf) ?? [];
    siblings.push(entry);
    entriesByParent.set(entry.dependencyOf, siblings);
  }

  const rows: RuntimeLicenseRow[] = [];
  const visited = new Set<RuntimeLicenseEntry>();
  const append = (entry: RuntimeLicenseEntry, depth: number) => {
    if (visited.has(entry)) return;
    visited.add(entry);
    rows.push({entry, depth});
    for (const child of entriesByParent.get(entry.name) ?? []) append(child, depth + 1);
  };

  for (const entry of entries) {
    if (!entry.dependencyOf || !entriesByName.has(entry.dependencyOf)) append(entry, 0);
  }
  for (const entry of entries) append(entry, 0);
  return rows;
}

const tabIcons = {
  general: faGear,
  shortcuts: faKeyboard,
  images: faImage,
  audio: faMusic,
  videos: faVideo,
  pdf: faFilePdf,
};

const mediaCategories: MediaCategory[] = ['images', 'audio', 'videos', 'pdf'];
const tabTranslationKeys: Record<SettingsTab, 'settingsTabGeneral' | 'settingsTabShortcuts' | 'settingsTabImages' | 'settingsTabAudio' | 'settingsTabVideos' | 'settingsTabPdf'> = {
  general: 'settingsTabGeneral',
  shortcuts: 'settingsTabShortcuts',
  images: 'settingsTabImages',
  audio: 'settingsTabAudio',
  videos: 'settingsTabVideos',
  pdf: 'settingsTabPdf',
};
const mediaDescriptionKeys: Record<MediaCategory, 'settingsImagesDescription' | 'settingsAudioDescription' | 'settingsVideosDescription' | 'settingsPdfDescription'> = {
  images: 'settingsImagesDescription',
  audio: 'settingsAudioDescription',
  videos: 'settingsVideosDescription',
  pdf: 'settingsPdfDescription',
};
const selectClass = 'mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20';
const cardClass = 'rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5';

export function SettingsScreen() {
  const {t} = useTranslation();
  const {settings, updateSettings} = useAppSettings();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [autostartAvailable, setAutostartAvailable] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [autostartError, setAutostartError] = useState('');
  const [runtimeLicensesOpen, setRuntimeLicensesOpen] = useState(false);
  const [runtimeLicenses, setRuntimeLicenses] = useState<RuntimeLicenseEntry[] | null>(null);
  const [runtimeLicensesLoading, setRuntimeLicensesLoading] = useState(false);
  const [runtimeLicensesLoadError, setRuntimeLicensesLoadError] = useState(false);

  useEffect(() => {
    const available = isTauri();
    setAutostartAvailable(available);
    if (available) {
      void isEnabled().then((enabled) => {
        updateSettings((current) => ({
          ...current,
          general: {...current.general, launchAtStartup: enabled},
        }));
      }).catch((error: unknown) => setAutostartError(String(error)));
    }
  }, [updateSettings]);

  useEffect(() => {
    if (isTauri()) {
      void getCurrentWindow().setDecorations(false);
    }
  }, []);

  const updateGeneral = (patch: Partial<AppSettings['general']>) => {
    updateSettings((current) => ({...current, general: {...current.general, ...patch}}));
  };

  const updateMedia = (category: MediaCategory, patch: Partial<AppSettings['media'][MediaCategory]>) => {
    updateSettings((current) => ({
      ...current,
      media: {...current.media, [category]: {...current.media[category], ...patch}},
    }));
  };

  const setFormatQuality = (category: MediaCategory, format: string, quality: number) => {
    updateSettings((current) => ({
      ...current,
      media: {
        ...current.media,
        [category]: {
          ...current.media[category],
          qualityByFormat: {...current.media[category].qualityByFormat, [format]: quality},
        },
      },
    }));
  };

  const setLaunchAtStartup = async (enabled: boolean) => {
    setAutostartError('');
    setAutostartBusy(true);
    try {
      if (enabled) await enable();
      else await disable();
      updateGeneral({launchAtStartup: enabled});
    } catch (error) {
      setAutostartError(String(error));
    } finally {
      setAutostartBusy(false);
    }
  };

  const showRuntimeLicenses = async () => {
    setRuntimeLicensesOpen(true);
    setRuntimeLicensesLoadError(false);
    if (!isTauri() || runtimeLicenses !== null) return;

    setRuntimeLicensesLoading(true);
    try {
      setRuntimeLicenses(await invoke<RuntimeLicenseEntry[]>('get_runtime_licenses'));
    } catch {
      setRuntimeLicensesLoadError(true);
    } finally {
      setRuntimeLicensesLoading(false);
    }
  };

  const closeRuntimeLicenses = useCallback(() => setRuntimeLicensesOpen(false), []);

  const closeWindow = useCallback(() => {
    if (isTauri()) {
      void getCurrentWindow().close();
    } else {
      window.close();
    }
  }, []);

  const tabName = (tab: SettingsTab) => t(tabTranslationKeys[tab]);
  const mediaTitle = (category: MediaCategory) => t(category);
  const mediaDescription = (category: MediaCategory) => t(mediaDescriptionKeys[category]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-7 pb-10 pt-7">
        <header className="mb-6 flex items-start justify-between gap-5">
          <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-600/15 text-violet-300">
              <FontAwesomeIcon icon={faGear} />
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">Biolaris Media</p>
              <h1 className="text-2xl font-bold tracking-tight">{t('settingsTitle')}</h1>
              <p className="mt-1 text-sm text-zinc-400">{t('settingsDescription')}</p>
            </div>
          </div>
          <button onClick={closeWindow} aria-label={t('close')} className="grid h-9 w-9 place-items-center rounded-xl border border-zinc-800 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 cursor-pointer">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </header>

        <nav aria-label={t('settingsCategories')} className="mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60 p-1.5">
          {(['general', 'shortcuts', ...mediaCategories] as SettingsTab[]).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`flex min-w-fit flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition ${activeTab === tab ? 'bg-violet-600 text-white shadow-sm shadow-violet-950/40' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'}`}
            >
              <FontAwesomeIcon icon={tabIcons[tab]} className="text-xs" />
              {tabName(tab)}
            </button>
          ))}
        </nav>

        <section role="tabpanel" aria-label={tabName(activeTab)}>
          {activeTab === 'general' ? (
            <GeneralSettings
              settings={settings}
              autostartAvailable={autostartAvailable}
              autostartBusy={autostartBusy}
              autostartError={autostartError}
              onShowRuntimeLicenses={() => void showRuntimeLicenses()}
              onLanguageChange={(language) => updateGeneral({language})}
              onThemeChange={(theme) => updateGeneral({theme})}
              onAutoRenameOutputsChange={(enabled) => updateGeneral({autoRenameOutputs: enabled})}
              onAutostartChange={(enabled) => void setLaunchAtStartup(enabled)}
              onUpdateSettings={(patch) => updateGeneral(patch)}
            />
          ) : activeTab === 'shortcuts' ? (
            <ShortcutsSettings />
          ) : (
            <MediaSettings
              category={activeTab}
              settings={settings}
              title={mediaTitle(activeTab)}
              description={mediaDescription(activeTab)}
              onDefaultFormatChange={(defaultFormat) => updateMedia(activeTab, {defaultFormat: defaultFormat as AppSettings['media'][MediaCategory]['defaultFormat']})}
              onQualityChange={(format, quality) => setFormatQuality(activeTab, format, quality)}
            />
          )}
        </section>

        <div className="mt-6 flex items-center gap-2 text-xs text-zinc-500" role="status" aria-live="polite">
          <FontAwesomeIcon icon={faCheck} className="text-emerald-400" />
          {t('settingsSavedAutomatically')}
        </div>

        <footer className="mt-8 border-t border-zinc-800 pt-4 text-xs leading-relaxed text-zinc-500">
          <p>{t('licenseNoticeCopyright')}</p>
          <p className="mt-1">{t('licenseNoticeTerms')}</p>
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-violet-300 underline underline-offset-2 hover:text-violet-200"
          >
            {t('licenseNoticeLink')}
          </a>
        </footer>
      </div>
      {runtimeLicensesOpen && (
        <RuntimeLicensesDialog
          entries={runtimeLicenses ?? []}
          loading={runtimeLicensesLoading}
          loadError={runtimeLicensesLoadError}
          onClose={closeRuntimeLicenses}
        />
      )}
    </div>
  );
}

type GeneralSettingsProps = {
  settings: AppSettings;
  autostartAvailable: boolean;
  autostartBusy: boolean;
  autostartError: string;
  onShowRuntimeLicenses: () => void;
  onLanguageChange: (language: string) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onAutoRenameOutputsChange: (enabled: boolean) => void;
  onAutostartChange: (enabled: boolean) => void;
  onUpdateSettings: (patch: Partial<AppSettings['general']>) => void;
};

function GeneralSettings({settings, autostartAvailable, autostartBusy, autostartError, onShowRuntimeLicenses, onLanguageChange, onThemeChange, onAutoRenameOutputsChange, onAutostartChange, onUpdateSettings}: Readonly<GeneralSettingsProps>) {
  const {t} = useTranslation();
  const updater = useUpdater();
  const languageOptions = Object.entries(languageNames).sort(([codeA, nameA], [codeB, nameB]) => {
    if (codeA === 'en') return -1;
    if (codeB === 'en') return 1;
    return nameA.localeCompare(nameB);
  });

  return (
    <div className="space-y-4">
      <div className="mb-5">
        <h2 className="text-lg font-semibold">{t('settingsTabGeneral')}</h2>
        <p className="mt-1 text-sm text-zinc-400">{t('settingsGeneralDescription')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={cardClass}>
          <div className="mb-3 flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-violet-300"><FontAwesomeIcon icon={faLanguage} /></span>
            <div><h3 className="text-sm font-semibold">{t('language')}</h3><p className="text-xs text-zinc-500">{t('settingsLanguageDescription')}</p></div>
          </div>
          <select value={settings.general.language} onChange={(event) => onLanguageChange(event.target.value)} className={selectClass} aria-label={t('language')}>
            {languageOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </section>

        <section className={cardClass}>
          <div className="mb-3 flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-violet-300"><FontAwesomeIcon icon={faMoon} /></span>
            <div><h3 className="text-sm font-semibold">{t('settingsTheme')}</h3><p className="text-xs text-zinc-500">{t('settingsThemeDescription')}</p></div>
          </div>
          <select value={settings.general.theme} onChange={(event) => onThemeChange(event.target.value as ThemePreference)} className={selectClass} aria-label={t('settingsTheme')}>
            <option value="system">{t('themeSystem')}</option>
            <option value="light">{t('themeLight')}</option>
            <option value="dark">{t('themeDark')}</option>
          </select>
        </section>

        <section className={`${cardClass} md:col-span-2`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">{t('settingsAutoRenameOutputs')}</h3>
              <p className="mt-1 text-xs text-zinc-500">{t('settingsAutoRenameOutputsDescription')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.general.autoRenameOutputs}
              aria-label={t('settingsAutoRenameOutputs')}
              onClick={() => onAutoRenameOutputsChange(!settings.general.autoRenameOutputs)}
              className={`relative h-7 w-12 rounded-full transition ${settings.general.autoRenameOutputs ? 'bg-violet-600' : 'bg-zinc-700'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.autoRenameOutputs ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
        </section>

        <section className={`${cardClass} md:col-span-2`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-violet-300"><FontAwesomeIcon icon={faRocket} /></span>
              <div><h3 className="text-sm font-semibold">{t('settingsLaunchAtStartup')}</h3><p className="mt-1 text-xs text-zinc-500">{t('settingsLaunchAtStartupDescription')}</p></div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.general.launchAtStartup}
              aria-label={t('settingsLaunchAtStartup')}
              disabled={!autostartAvailable || autostartBusy}
              onClick={() => onAutostartChange(!settings.general.launchAtStartup)}
              className={`relative h-7 w-12 rounded-full transition ${settings.general.launchAtStartup ? 'bg-violet-600' : 'bg-zinc-700'} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.launchAtStartup ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          {!autostartAvailable && <p className="mt-3 text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
          {autostartError && <p className="mt-3 text-xs text-red-400">{t('settingsAutostartError', {error: autostartError})}</p>}
        </section>

        <section className={cardClass}>
          <div className="mb-3 flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-800 text-violet-300"><FontAwesomeIcon icon={faPlayCircle} /></span>
            <div><h3 className="text-sm font-semibold">{t('settingsOnboarding')}</h3><p className="text-xs text-zinc-500">{t('settingsOnboardingDescription')}</p></div>
          </div>
          <button
            type="button"
            onClick={() => {
              try { window.localStorage.removeItem('biolaris-onboarding-complete'); } catch { /* ignore */ }
              window.location.href = '/?onboarding=1';
            }}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            {t('settingsRestartOnboarding')}
          </button>
        </section>

        <section className={`${cardClass} md:col-span-2`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">{t('settingsUpdates')}</h3>
              <p className="mt-1 text-xs text-zinc-500">{t('settingsUpdatesDescription')}</p>
            </div>
            <button
              type="button"
              onClick={() => void updater.checkForUpdates(true)}
              disabled={!isTauri() || updater.stage === 'checking'}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updater.stage === 'checking' ? t('settingsCheckingUpdates') : t('settingsCheckUpdates')}
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4">
            <div>
              <h4 className="text-sm font-medium">{t('settingsAutomaticUpdates')}</h4>
              <p className="mt-1 text-xs text-zinc-500">{t('settingsAutomaticUpdatesDescription')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.general.automaticUpdates}
              aria-label={t('settingsAutomaticUpdates')}
              disabled={!isTauri()}
              onClick={() => onUpdateSettings({automaticUpdates: !settings.general.automaticUpdates})}
              className={`relative h-7 w-12 rounded-full transition ${settings.general.automaticUpdates ? 'bg-violet-600' : 'bg-zinc-700'} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.general.automaticUpdates ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          <label className="mt-4 block max-w-sm text-sm font-medium" htmlFor="update-check-interval">
            {t('settingsUpdateFrequency')}
            <select
              id="update-check-interval"
              value={settings.general.updateCheckInterval}
              onChange={(event) => onUpdateSettings({updateCheckInterval: event.target.value as AppSettings['general']['updateCheckInterval']})}
              disabled={!isTauri() || !settings.general.automaticUpdates}
              className={selectClass}
            >
              <option value="5m">{t('settingsEveryFiveMinutes')}</option>
              <option value="daily">{t('settingsEveryDay')}</option>
              <option value="weekly">{t('settingsEveryWeek')}</option>
            </select>
          </label>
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
                <div className="h-full rounded-full bg-violet-500" style={{width: `${updater.progress}%`}} />
              </div>
            </div>
          )}
          {updater.stage === 'ready' && <p className="mt-3 text-xs text-emerald-300" role="status">{t('updateReady')}</p>}
          {updater.stage === 'installed' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-emerald-300" role="status">{t('updateInstalled')}</p>
              <button type="button" onClick={() => void updater.installUpdate(true)} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500">{t('updateRelaunchInstall')}</button>
            </div>
          )}
          {updater.result === 'up-to-date' && <p className="mt-3 text-xs text-emerald-300" role="status">{t('settingsUpToDate')}</p>}
          {updater.error && <p className="mt-3 text-xs text-red-400" role="alert">{t('settingsUpdateCheckError', {error: updater.error})}</p>}
        </section>

        <section className={`${cardClass} md:col-span-2`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">{t('settingsRuntimeLicenses')}</h3>
              <p className="mt-1 text-xs text-zinc-500">{t('settingsRuntimeLicensesDescription')}</p>
            </div>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={onShowRuntimeLicenses}
              disabled={!isTauri()}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('settingsShowRuntimeLicenses')}
            </button>
          </div>
          {!isTauri() && <p className="mt-3 text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
        </section>
      </div>
    </div>
  );
}

type RuntimeLicensesDialogProps = {
  entries: RuntimeLicenseEntry[];
  loading: boolean;
  loadError: boolean;
  onClose: () => void;
};

function RuntimeLicensesDialog({entries, loading, loadError, onClose}: Readonly<RuntimeLicensesDialogProps>) {
  const {t} = useTranslation();
  const rows = buildRuntimeLicenseRows(entries);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="runtime-licenses-title"
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl"
      >
        <header className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
          <h2 id="runtime-licenses-title" className="text-lg font-semibold">{t('runtimeLicensesTitle')}</h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={t('runtimeLicensesClose')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-zinc-700 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </header>

        <div className="overflow-auto p-5">
          {loading ? (
            <p className="py-8 text-center text-sm text-zinc-400" role="status">{t('runtimeLicensesLoading')}</p>
          ) : loadError ? (
            <p className="py-8 text-center text-sm text-red-300" role="alert">{t('runtimeLicensesLoadError')}</p>
          ) : entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">{t('runtimeLicensesEmpty')}</p>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-zinc-900 text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesName')}</th>
                  <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesAuthor')}</th>
                  <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesLicense')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({entry, depth}) => (
                  <tr key={`${entry.dependencyOf ?? 'runtime'}-${entry.name}-${entry.author}-${entry.license}`} className="odd:bg-zinc-800/40">
                    <td className="border-b border-zinc-800 px-3 py-3 font-medium text-zinc-100" style={{paddingLeft: `${0.75 + depth * 1.5}rem`}}>
                      {depth > 0 && <span aria-hidden="true" className="mr-2 text-zinc-500">↳</span>}
                      {entry.name}
                    </td>
                    <td className="border-b border-zinc-800 px-3 py-3 text-zinc-300">{entry.author}</td>
                    <td className="border-b border-zinc-800 px-3 py-3 font-mono text-xs text-violet-200">{entry.license}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

const ONBOARDING_PARAM_KEY = 'onboarding';

type MediaSettingsProps = {
  category: MediaCategory;
  settings: AppSettings;
  title: string;
  description: string;
  onDefaultFormatChange: (format: string) => void;
  onQualityChange: (format: string, quality: number) => void;
};

function MediaSettings({category, settings, title, description, onDefaultFormatChange, onQualityChange}: Readonly<MediaSettingsProps>) {
  const {t} = useTranslation();
  const categorySettings = settings.media[category];
  const formats = MEDIA_FORMATS[category];

  return (
    <div>
      <div className="mb-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-zinc-400">{description}</p>
      </div>

      <section className={`${cardClass} mb-4`}>
        <label htmlFor="default-format" className="block text-sm font-semibold">{t('settingsDefaultOutputFormat')}</label>
        <p className="mt-1 text-xs text-zinc-500">{t('settingsDefaultOutputFormatDescription', {category: title.toLowerCase()})}</p>
        <select id="default-format" value={categorySettings.defaultFormat} onChange={(event) => onDefaultFormatChange(event.target.value)} className={`${selectClass} max-w-sm`}>
          {formats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
        </select>
      </section>

      <section className={cardClass}>
        <div className="mb-4">
          <h3 className="text-sm font-semibold">{t('settingsQualityByFormat')}</h3>
          <p className="mt-1 text-xs text-zinc-500">{t('settingsQualityByFormatDescription')}</p>
        </div>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {formats.map((format) => {
            const quality = categorySettings.qualityByFormat[format] ?? 80;
            return (
              <label key={format} className="block min-w-0">
                <span className="mb-2 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-zinc-200">{format.toUpperCase()}</span>
                  <span className="tabular-nums text-zinc-400">{quality}%</span>
                </span>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={quality}
                  aria-label={t('settingsQualityForFormat', {format: format.toUpperCase()})}
                  onChange={(event) => onQualityChange(format, Number(event.target.value))}
                  className="w-full accent-violet-500"
                />
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}

const SHORTCUT_LIST = [
  { key: '1', label: 'convert' as const },
  { key: '2', label: 'compress' as const },
  { key: '3', label: 'crop' as const },
  { key: '4', label: 'combineVideos' as const },
  { key: '5', label: 'slideshow' as const },
  { key: '6', label: 'appIcon' as const },
  { key: '7', label: 'removeBackground' as const },
  { key: '8', label: 'vectorize' as const },
  { key: '9', label: 'downloadVideo' as const },
  { key: '0', label: 'mergeAudio' as const },
  { key: '-', label: 'splitByChapter' as const },
];

function ShortcutsSettings() {
  const {t} = useTranslation();
  const modKey = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl';

  return (
    <div>
      <div className="mb-5">
        <h2 className="text-lg font-semibold">{t('settingsTabShortcuts')}</h2>
        <p className="mt-1 text-sm text-zinc-400">{t('settingsShortcutsDescription')}</p>
      </div>

      <section className={cardClass}>
        <div className="mb-4">
          <h3 className="text-sm font-semibold">{t('settingsShortcutsMedia')}</h3>
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(0, 9).map((item) => (
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      <section className={`${cardClass} mt-4`}>
        <div className="mb-4">
          <h3 className="text-sm font-semibold">{t('settingsShortcutsAudio')}</h3>
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(9, 11).map((item) => (
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      <section className={`${cardClass} mt-4`}>
        <div className="mb-4">
          <h3 className="text-sm font-semibold">{t('settingsShortcutsSettings')}</h3>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
            <span className="text-sm text-zinc-200">{t('settings')}</span>
            <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
              {modKey} ,
            </kbd>
          </div>
        </div>
      </section>

      {!isTauri() && (
        <p className="mt-4 text-xs text-amber-300">{t('settingsShortcutsNote')}</p>
      )}
    </div>
  );
}
