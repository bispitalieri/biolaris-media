import {useEffect, useState, type SelectHTMLAttributes} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faArrowUpRightFromSquare, faBookOpen, faBug, faCheck, faChevronUp, faChevronDown, faCircleInfo, faCode, faDownload, faFilePdf, faFolderOpen, faGear, faGlobe, faImage, faKeyboard, faLanguage, faLock, faMagnifyingGlass, faMicrochip, faMoon, faMusic, faPalette, faPlayCircle, faRocket, faScaleBalanced, faShieldHalved, faStar, faTriangleExclamation, faUser, faVideo, faWifi, faXmark} from '@fortawesome/free-solid-svg-icons';
import {disable, enable, isEnabled} from '@tauri-apps/plugin-autostart';
import {isTauri} from '@tauri-apps/api/core';
import {getVersion} from '@tauri-apps/api/app';
import {open} from '@tauri-apps/plugin-shell';
import {useTranslation} from 'react-i18next';
import {languageNames} from '../lib/i18n';
import {DEFAULT_ACCENT_COLOR, MEDIA_FORMATS, type AppSettings, type MediaCategory, type ThemePreference, useAppSettings} from '../lib/settings';
import {useUpdater} from '../lib/updater';
import {openRuntimeLicensesWindow, startOnboardingFromSettings} from '../lib/windows';

type SettingsTab = 'general' | 'shortcuts' | 'about' | MediaCategory;

const tabIcons = {
  general: faGear,
  shortcuts: faKeyboard,
  about: faCircleInfo,
  images: faImage,
  audio: faMusic,
  videos: faVideo,
  pdf: faFilePdf,
};

const mediaCategories: MediaCategory[] = ['images', 'audio', 'videos', 'pdf'];
const tabTranslationKeys: Record<SettingsTab, 'settingsTabGeneral' | 'settingsTabShortcuts' | 'settingsTabAbout' | 'settingsTabImages' | 'settingsTabAudio' | 'settingsTabVideos' | 'settingsTabPdf'> = {
  general: 'settingsTabGeneral',
  shortcuts: 'settingsTabShortcuts',
  about: 'settingsTabAbout',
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
const selectClass = 'w-full appearance-none rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none transition accent-focus';
const cardClass = 'settings-card rounded-xl border border-[color:var(--settings-card-border)] bg-zinc-900/70 p-5';
const settingsTabs: SettingsTab[] = ['general', 'shortcuts', ...mediaCategories, 'about'];
const accentPresets = ['#0a84ff', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#5e5ce6'];
const tabIconColors: Record<SettingsTab, string> = {
  general: 'text-blue-400',
  shortcuts: 'text-amber-400',
  about: 'text-cyan-400',
  images: 'text-purple-400',
  audio: 'text-pink-400',
  videos: 'text-orange-400',
  pdf: 'text-red-400',
};

function matchesSearch(query: string, ...values: string[]) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return normalizedQuery.length === 0 || values.join(' ').toLocaleLowerCase().includes(normalizedQuery);
}

function SelectControl({children, ...props}: Readonly<SelectHTMLAttributes<HTMLSelectElement>>) {
  return (
    <div className="relative">
      <select {...props} className={`${selectClass} pr-9 ${props.className ?? ''}`}>
        {children}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex flex-col justify-center text-[8px] leading-[7px] text-zinc-400" aria-hidden="true">
        <FontAwesomeIcon icon={faChevronUp} />
        <FontAwesomeIcon icon={faChevronDown} />
      </span>
    </div>
  );
}

export function SettingsScreen() {
  const {t} = useTranslation();
  const {settings, updateSettings} = useAppSettings();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [autostartAvailable, setAutostartAvailable] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [autostartError, setAutostartError] = useState('');
  const [runtimeLicensesOpenError, setRuntimeLicensesOpenError] = useState(false);
  const [externalLinkOpenError, setExternalLinkOpenError] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [appVersionLoadError, setAppVersionLoadError] = useState(false);
  const [onboardingLaunchError, setOnboardingLaunchError] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    void getVersion().then((version) => {
      if (active) setAppVersion(version);
    }).catch(() => {
      if (active) setAppVersionLoadError(true);
    });
    return () => {
      active = false;
    };
  }, []);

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
    setRuntimeLicensesOpenError(false);
    try {
      await openRuntimeLicensesWindow();
    } catch {
      setRuntimeLicensesOpenError(true);
    }
  };

  const openExternalLink = async (url: string) => {
    setExternalLinkOpenError(false);
    try {
      await open(url);
    } catch {
      setExternalLinkOpenError(true);
    }
  };

  const restartOnboarding = async () => {
    setOnboardingLaunchError(false);
    try {
      await startOnboardingFromSettings();
    } catch {
      setOnboardingLaunchError(true);
    }
  };

  const tabName = (tab: SettingsTab) => t(tabTranslationKeys[tab]);
  const mediaTitle = (category: MediaCategory) => t(category);
  const mediaDescription = (category: MediaCategory) => t(mediaDescriptionKeys[category]);
  const tabSearchDetails = (tab: SettingsTab) => {
    if (tab === 'general') {
      return [
        t('settingsGeneralDescription'), t('language'), t('settingsLanguageDescription'),
        t('settingsTheme'), t('settingsThemeDescription'), t('themeSystem'), t('themeLight'), t('themeDark'),
        t('settingsAccentColor'), t('settingsAccentColorDescription'), t('settingsAccentColorReset'),
        t('settingsAutoRenameOutputs'), t('settingsAutoRenameOutputsDescription'),
        t('settingsLaunchAtStartup'), t('settingsLaunchAtStartupDescription'),
        t('settingsOnboarding'), t('settingsOnboardingDescription'),
        t('settingsUpdates'), t('settingsUpdatesDescription'), t('settingsCheckUpdates'),
        t('settingsAutomaticUpdates'), t('settingsAutomaticUpdatesDescription'), t('settingsUpdateFrequency'),
      ].join(' ');
    }
    if (tab === 'shortcuts') {
      return [t('settingsShortcutsDescription'), t('settingsShortcutsMedia'), t('settingsShortcutsAudio'), t('settingsShortcutsSettings'), ...SHORTCUT_LIST.map((item) => t(item.label))].join(' ');
    }
    if (tab === 'about') {
      return getAboutSearchDetails(t).join(' ');
    }
    return [
      mediaTitle(tab), mediaDescription(tab), t('settingsDefaultOutputFormat'),
      t('settingsDefaultOutputFormatDescription', {category: mediaTitle(tab).toLowerCase()}),
      t('settingsQualityByFormat'), t('settingsQualityByFormatDescription'),
      ...MEDIA_FORMATS[tab].map((format) => format.toUpperCase()),
    ].join(' ');
  };
  const visibleTabs = settingsTabs.filter((tab) => matchesSearch(searchQuery, tabName(tab), tabSearchDetails(tab)));
  const selectedTab = visibleTabs.includes(activeTab) ? activeTab : visibleTabs[0];
  const tabOnlySearch = selectedTab !== undefined && matchesSearch(searchQuery, tabName(selectedTab), selectedTab === 'general' ? t('settingsGeneralDescription') : selectedTab === 'shortcuts' ? t('settingsShortcutsDescription') : selectedTab === 'about' ? t('settingsAboutDescription') : mediaDescription(selectedTab));

  return (
    <div className="flex h-full min-h-0 overflow-hidden text-zinc-100">
      <aside className="app-sidebar flex w-[240px] shrink-0 flex-col px-4 pb-5 pt-4">
        <label className="relative mb-5 block">
          <FontAwesomeIcon icon={faMagnifyingGlass} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t('settingsSearchPlaceholder')}
            aria-label={t('settingsSearchPlaceholder')}
            className="w-full rounded-lg border border-zinc-700/70 bg-zinc-800/70 py-2 pl-9 pr-8 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 accent-focus"
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} aria-label={t('close')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-100">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </label>
        <nav aria-label={t('settingsCategories')} role="tablist" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {visibleTabs.map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={selectedTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition ${selectedTab === tab ? 'accent-fill font-bold!' : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'}`}
            >
              <FontAwesomeIcon icon={tabIcons[tab]} className={`w-4 text-center ${selectedTab === tab ? '' : tabIconColors[tab]}`} />
              {tabName(tab)}
            </button>
          ))}
          {visibleTabs.length === 0 && <p className="px-2 py-3 text-xs leading-relaxed text-zinc-500">{t('settingsNoSearchResults')}</p>}
        </nav>
      </aside>

      <main className="app-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[820px] px-8 pb-8 pt-7">
          {selectedTab ? (
          <>
            <header className="mb-6">
              <p className="text-xs font-medium text-zinc-500">Biolaris Media</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">{tabName(selectedTab)}</h1>
              <p className="mt-1 text-sm text-zinc-400">{selectedTab === 'general' ? t('settingsGeneralDescription') : selectedTab === 'shortcuts' ? t('settingsShortcutsDescription') : selectedTab === 'about' ? t('settingsAboutDescription') : mediaDescription(selectedTab)}</p>
              {selectedTab === 'about' && (appVersion || appVersionLoadError) && <p className="mt-1 text-xs text-zinc-500">{appVersion ? `${t('aboutVersionLabel')}: ${appVersion}` : t('aboutVersionUnavailable')}</p>}
            </header>
            <section role="tabpanel" aria-label={tabName(selectedTab)}>
              {selectedTab === 'general' ? (
                <GeneralSettings
                  settings={settings}
                  searchQuery={tabOnlySearch ? '' : searchQuery}
                  autostartAvailable={autostartAvailable}
                  autostartBusy={autostartBusy}
                  autostartError={autostartError}
                  onboardingLaunchError={onboardingLaunchError}
                  onRestartOnboarding={restartOnboarding}
                  onLanguageChange={(language) => updateGeneral({language})}
                  onThemeChange={(theme) => updateGeneral({theme})}
                  onAccentColorChange={(accentColor) => updateGeneral({accentColor})}
                  onAutoRenameOutputsChange={(enabled) => updateGeneral({autoRenameOutputs: enabled})}
                  onAutostartChange={(enabled) => void setLaunchAtStartup(enabled)}
                  onUpdateSettings={(patch) => updateGeneral(patch)}
                />
              ) : selectedTab === 'shortcuts' ? (
                <ShortcutsSettings searchQuery={tabOnlySearch ? '' : searchQuery} />
              ) : selectedTab === 'about' ? (
                <AboutSettings
                  searchQuery={tabOnlySearch ? '' : searchQuery}
                  runtimeLicensesOpenError={runtimeLicensesOpenError}
                  externalLinkOpenError={externalLinkOpenError}
                  onShowRuntimeLicenses={showRuntimeLicenses}
                  onOpenExternalLink={openExternalLink}
                />
              ) : (
                <MediaSettings
                  category={selectedTab}
                  settings={settings}
                  title={mediaTitle(selectedTab)}
                  description={mediaDescription(selectedTab)}
                  searchQuery={tabOnlySearch ? '' : searchQuery}
                  onDefaultFormatChange={(defaultFormat) => updateMedia(selectedTab, {defaultFormat: defaultFormat as AppSettings['media'][MediaCategory]['defaultFormat']})}
                  onQualityChange={(format, quality) => setFormatQuality(selectedTab, format, quality)}
                />
              )}
            </section>
            {selectedTab !== 'about' && (
              <div className="mt-6 flex items-center gap-2 text-xs text-zinc-500" role="status" aria-live="polite">
                <FontAwesomeIcon icon={faCheck} className="text-emerald-400" />
                {t('settingsSavedAutomatically')}
              </div>
            )}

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
          </>
          ) : (
            <p className="mt-8 text-sm text-zinc-400">{t('settingsNoSearchResults')}</p>
          )}
      </div>
      </main>
    </div>
  );
}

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
  onAutostartChange: (enabled: boolean) => void;
  onUpdateSettings: (patch: Partial<AppSettings['general']>) => void;
};

function GeneralSettings({settings, searchQuery, autostartAvailable, autostartBusy, autostartError, onboardingLaunchError, onRestartOnboarding, onLanguageChange, onThemeChange, onAccentColorChange, onAutoRenameOutputsChange, onAutostartChange, onUpdateSettings}: Readonly<GeneralSettingsProps>) {
  const {t} = useTranslation();
  const updater = useUpdater();
  const languageOptions = Object.entries(languageNames).sort(([codeA, nameA], [codeB, nameB]) => {
    if (codeA === 'en') return -1;
    if (codeB === 'en') return 1;
    return nameA.localeCompare(nameB);
  });

  return (
    <div className="space-y-4">
      {matchesSearch(searchQuery, t('language'), t('settingsLanguageDescription')) && <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <CardHeading icon={faLanguage} title={t('language')} description={t('settingsLanguageDescription')} color="text-blue-400" compact />
            <div className="w-full sm:w-48">
              <SelectControl value={settings.general.language} onChange={(event) => onLanguageChange(event.target.value)} aria-label={t('language')}>
                {languageOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </SelectControl>
            </div>
          </div>
        </section>}

      {matchesSearch(searchQuery, t('settingsTheme'), t('settingsThemeDescription'), t('themeSystem'), t('themeLight'), t('themeDark')) && <section className={cardClass}>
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

      {matchesSearch(searchQuery, t('settingsAccentColor'), t('settingsAccentColorDescription'), t('settingsAccentColorReset')) && <section className={cardClass}>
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

      {matchesSearch(searchQuery, t('settingsAutoRenameOutputs'), t('settingsAutoRenameOutputsDescription')) && <section className={cardClass}>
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

      {matchesSearch(searchQuery, t('settingsLaunchAtStartup'), t('settingsLaunchAtStartupDescription')) && <section className={cardClass}>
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

      {matchesSearch(searchQuery, t('settingsOnboarding'), t('settingsOnboardingDescription'), t('settingsRestartOnboarding')) && <section className={cardClass}>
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

      {(matchesSearch(searchQuery, t('settingsUpdates'), t('settingsUpdatesDescription'), t('settingsCheckUpdates'), t('settingsCheckingUpdates'), t('settingsUpToDate')) || matchesSearch(searchQuery, t('settingsAutomaticUpdates'), t('settingsAutomaticUpdatesDescription'), t('settingsUpdateFrequency'), t('settingsEveryFiveMinutes'), t('settingsEveryDay'), t('settingsEveryWeek'))) && <section className={cardClass}>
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

const aboutResourceRows = [
  {title: 'aboutRateTitle', description: 'aboutRateDescription', url: 'https://github.com/bispitalieri/biolaris-media', icon: faStar, tone: 'gold'},
  {title: 'aboutRepositoryTitle', description: 'aboutRepositoryDescription', url: 'https://github.com/bispitalieri/biolaris-media', icon: faCode, tone: 'blue'},
  {title: 'aboutReleasesTitle', description: 'aboutReleasesDescription', url: 'https://github.com/bispitalieri/biolaris-media/releases', icon: faDownload, tone: 'green'},
  {title: 'aboutDocumentationTitle', description: 'aboutDocumentationDescription', url: 'https://github.com/bispitalieri/biolaris-media#readme', icon: faBookOpen, tone: 'purple'},
  {title: 'aboutIssuesTitle', description: 'aboutIssuesDescription', url: 'https://github.com/bispitalieri/biolaris-media/issues', icon: faBug, tone: 'orange'},
  {title: 'aboutAuthorTitle', description: 'aboutAuthorDescription', url: 'https://github.com/bispitalieri', icon: faUser, tone: 'cyan'},
] as const;

const aboutPrivacyRows = [
  {title: 'aboutLocalTitle', description: 'aboutLocalDescription', icon: faLock, tone: 'green'},
  {title: 'aboutNetworkTitle', description: 'aboutNetworkDescription', icon: faWifi, tone: 'blue'},
  {title: 'aboutModelTitle', description: 'aboutModelDescription', icon: faMicrochip, tone: 'purple'},
  {title: 'aboutFilesTitle', description: 'aboutFilesDescription', icon: faFolderOpen, tone: 'orange'},
  {title: 'aboutUpdatesTitle', description: 'aboutUpdatesDescription', icon: faShieldHalved, tone: 'cyan'},
  {title: 'aboutServiceTitle', description: 'aboutServiceDescription', icon: faGlobe, tone: 'gold'},
] as const;

const aboutTechnicalRows = [
  {title: 'aboutFormatsTitle', description: 'aboutFormatsDescription', icon: faImage, tone: 'purple'},
  {title: 'aboutPdfTitle', description: 'aboutPdfDescription', icon: faTriangleExclamation, tone: 'orange'},
  {title: 'aboutCodecTitle', description: 'aboutCodecDescription', icon: faMicrochip, tone: 'blue'},
  {title: 'aboutVideoTitle', description: 'aboutVideoDescription', icon: faDownload, tone: 'cyan'},
  {title: 'aboutOutputTitle', description: 'aboutOutputDescription', icon: faScaleBalanced, tone: 'gold'},
] as const;

type AboutTextKey =
  | 'settingsAboutDescription'
  | 'aboutVersionLabel' | 'aboutVersionUnavailable'
  | 'aboutResourcesTitle' | 'aboutResourcesDescription'
  | 'aboutPrivacyTitle' | 'aboutPrivacyDescription'
  | 'aboutTechnicalTitle' | 'aboutTechnicalDescription'
  | 'settingsRuntimeLicenses' | 'settingsRuntimeLicensesDescription' | 'settingsShowRuntimeLicenses'
  | 'settingsDesktopOnly' | 'settingsRuntimeLicensesOpenError' | 'aboutLinkOpenError'
  | (typeof aboutResourceRows)[number]['title' | 'description']
  | (typeof aboutPrivacyRows)[number]['title' | 'description']
  | (typeof aboutTechnicalRows)[number]['title' | 'description'];

function getAboutSearchDetails(t: (key: AboutTextKey) => string) {
  return [
    t('settingsAboutDescription'),
    t('aboutVersionLabel'), t('aboutVersionUnavailable'),
    t('aboutResourcesTitle'), t('aboutResourcesDescription'),
    ...aboutResourceRows.flatMap((row) => [t(row.title), t(row.description), row.url]),
    t('settingsRuntimeLicenses'), t('settingsRuntimeLicensesDescription'), t('settingsShowRuntimeLicenses'),
    t('aboutPrivacyTitle'), t('aboutPrivacyDescription'),
    ...aboutPrivacyRows.flatMap((row) => [t(row.title), t(row.description)]),
    t('aboutTechnicalTitle'), t('aboutTechnicalDescription'),
    ...aboutTechnicalRows.flatMap((row) => [t(row.title), t(row.description)]),
  ];
}

function AboutSettings({searchQuery, runtimeLicensesOpenError, externalLinkOpenError, onShowRuntimeLicenses, onOpenExternalLink}: Readonly<{
  searchQuery: string;
  runtimeLicensesOpenError: boolean;
  externalLinkOpenError: boolean;
  onShowRuntimeLicenses: () => Promise<void>;
  onOpenExternalLink: (url: string) => Promise<void>;
}>) {
  const {t} = useTranslation();
  const sectionMatches = (title: AboutTextKey, description: AboutTextKey) => matchesSearch(searchQuery, t(title), t(description));
  const visibleResources = sectionMatches('aboutResourcesTitle', 'aboutResourcesDescription')
    ? aboutResourceRows
    : aboutResourceRows.filter((row) => matchesSearch(searchQuery, t(row.title), t(row.description), row.url));
  const visiblePrivacyRows = sectionMatches('aboutPrivacyTitle', 'aboutPrivacyDescription')
    ? aboutPrivacyRows
    : aboutPrivacyRows.filter((row) => matchesSearch(searchQuery, t(row.title), t(row.description)));
  const visibleTechnicalRows = sectionMatches('aboutTechnicalTitle', 'aboutTechnicalDescription')
    ? aboutTechnicalRows
    : aboutTechnicalRows.filter((row) => matchesSearch(searchQuery, t(row.title), t(row.description)));
  const showLicenses = matchesSearch(searchQuery, t('settingsRuntimeLicenses'), t('settingsRuntimeLicensesDescription'), t('settingsShowRuntimeLicenses'));

  return (
    <div className="space-y-4">
      {(visibleResources.length > 0 || showLicenses) && <section className={cardClass}>
        <AboutCardHeading title={t('aboutResourcesTitle')} description={t('aboutResourcesDescription')} />
        <div className="divide-y divide-[color:var(--settings-divider)]">
          {visibleResources.map((row) => (
            <button key={row.title} type="button" onClick={() => void onOpenExternalLink(row.url)} className="about-resource-row">
              <span className={`about-icon about-icon--${row.tone}`}><FontAwesomeIcon icon={row.icon} /></span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-[13px] font-semibold text-zinc-100">{t(row.title)}</span>
                <span className="mt-0.5 block truncate text-xs text-zinc-500">{t(row.description)}</span>
              </span>
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="shrink-0 text-xs text-zinc-500" aria-hidden="true" />
            </button>
          ))}
          {showLicenses && <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-zinc-100">{t('settingsRuntimeLicenses')}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{t('settingsRuntimeLicensesDescription')}</p>
            </div>
            <button type="button" onClick={() => void onShowRuntimeLicenses()} disabled={!isTauri()} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50">
              {t('settingsShowRuntimeLicenses')}
            </button>
            {!isTauri() && <p className="w-full text-xs text-amber-300">{t('settingsDesktopOnly')}</p>}
            {runtimeLicensesOpenError && <p className="w-full text-xs text-red-400" role="alert">{t('settingsRuntimeLicensesOpenError')}</p>}
          </div>}
        </div>
        {externalLinkOpenError && <p className="mt-3 text-xs text-red-400" role="alert">{t('aboutLinkOpenError')}</p>}
      </section>}

      {visiblePrivacyRows.length > 0 && <AboutInfoCard title={t('aboutPrivacyTitle')} description={t('aboutPrivacyDescription')} rows={visiblePrivacyRows} />}
      {visibleTechnicalRows.length > 0 && <AboutInfoCard title={t('aboutTechnicalTitle')} description={t('aboutTechnicalDescription')} rows={visibleTechnicalRows} />}
    </div>
  );
}

function AboutCardHeading({title, description}: Readonly<{ title: string; description: string }>) {
  return (
    <header className="mb-3">
      <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>
    </header>
  );
}

function AboutInfoCard({title, description, rows}: Readonly<{
  title: string;
  description: string;
  rows: readonly { title: AboutTextKey; description: AboutTextKey; icon: typeof faGear; tone: string }[]
}>) {
  const {t} = useTranslation();
  return (
    <section className={cardClass}>
      <AboutCardHeading title={title} description={description} />
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.title} className="flex items-start gap-3">
            <FontAwesomeIcon icon={row.icon} className={`about-detail-icon about-icon--${row.tone} mt-0.5 w-[18px] shrink-0 text-base`} aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-zinc-100">{t(row.title)}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{t(row.description)}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CardHeading({icon, title, description, color, compact = false}: Readonly<{
  icon: typeof faGear;
  title: string;
  description: string;
  color: string;
  compact?: boolean
}>) {
  return (
    <div className={`${compact ? 'mb-0 items-center' : 'mb-4 items-start'} flex gap-3`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-800 ${color}`}>
        <FontAwesomeIcon icon={icon} />
      </span>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>
      </div>
    </div>
  );
}

type MediaSettingsProps = {
  category: MediaCategory;
  settings: AppSettings;
  title: string;
  description: string;
  searchQuery: string;
  onDefaultFormatChange: (format: string) => void;
  onQualityChange: (format: string, quality: number) => void;
};

function MediaSettings({category, settings, title, description, searchQuery, onDefaultFormatChange, onQualityChange}: Readonly<MediaSettingsProps>) {
  const {t} = useTranslation();
  const categorySettings = settings.media[category];
  const formats = MEDIA_FORMATS[category];
  const showAllFormats = matchesSearch(searchQuery, t('settingsQualityByFormat'), t('settingsQualityByFormatDescription'));

  return (
    <div className="space-y-4">
      {matchesSearch(searchQuery, t('settingsDefaultOutputFormat'), t('settingsDefaultOutputFormatDescription', {category: title.toLowerCase()}), categorySettings.defaultFormat, ...formats) && <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={category === 'images' ? faImage : category === 'audio' ? faMusic : category === 'videos' ? faVideo : faFilePdf} title={t('settingsDefaultOutputFormat')} description={t('settingsDefaultOutputFormatDescription', {category: title.toLowerCase()})} color={tabIconColors[category]} compact />
          <div className="w-full sm:w-48">
            <SelectControl id="default-format" value={categorySettings.defaultFormat} onChange={(event) => onDefaultFormatChange(event.target.value)}>
              {formats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
            </SelectControl>
          </div>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsQualityByFormat'), t('settingsQualityByFormatDescription'), ...formats) && <section className={cardClass}>
        <CardHeading icon={faGear} title={t('settingsQualityByFormat')} description={t('settingsQualityByFormatDescription')} color="text-teal-400" />
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {formats.map((format) => {
            const quality = categorySettings.qualityByFormat[format] ?? 80;
            if (!showAllFormats && !matchesSearch(searchQuery, format, t('settingsQualityForFormat', {format: format.toUpperCase()}))) return null;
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
                  className="w-full accent-blue-500"
                />
              </label>
            );
          })}
        </div>
      </section>}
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

function ShortcutsSettings({searchQuery}: {searchQuery: string}) {
  const {t} = useTranslation();
  const modKey = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl';

  return (
    <div>
      {matchesSearch(searchQuery, t('settingsShortcutsMedia'), ...SHORTCUT_LIST.slice(0, 9).map((item) => t(item.label))) && <section className={cardClass}>
        <div className="mb-4">
          <CardHeading icon={faKeyboard} title={t('settingsShortcutsMedia')} description={t('settingsShortcutsDescription')} color="text-amber-400" />
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(0, 9).map((item) => (
            !matchesSearch(searchQuery, t('settingsShortcutsMedia'), t(item.label)) ? null :
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsShortcutsAudio'), ...SHORTCUT_LIST.slice(9, 11).map((item) => t(item.label))) && <section className={cardClass}>
        <div className="mb-4">
          <CardHeading icon={faMusic} title={t('settingsShortcutsAudio')} description={t('settingsShortcutsDescription')} color="text-pink-400" />
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(9, 11).map((item) => (
            !matchesSearch(searchQuery, t('settingsShortcutsAudio'), t(item.label)) ? null :
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsShortcutsSettings'), t('settings')) && <section className={cardClass}>
        <div className="mb-4">
          <CardHeading icon={faGear} title={t('settingsShortcutsSettings')} description={t('settingsShortcutsDescription')} color="text-blue-400" />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
            <span className="text-sm text-zinc-200">{t('settings')}</span>
            <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
              {modKey} ,
            </kbd>
          </div>
        </div>
      </section>}

      {!isTauri() && (
        <p className="mt-4 text-xs text-amber-300">{t('settingsShortcutsNote')}</p>
      )}
    </div>
  );
}
