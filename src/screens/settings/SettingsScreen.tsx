import {useEffect, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faCheck, faMagnifyingGlass, faXmark} from '@fortawesome/free-solid-svg-icons';
import {disable, enable, isEnabled} from '@tauri-apps/plugin-autostart';
import {isTauri} from '@tauri-apps/api/core';
import {getVersion} from '@tauri-apps/api/app';
import {open} from '@tauri-apps/plugin-shell';
import {useTranslation} from 'react-i18next';
import {MEDIA_FORMATS, type AppSettings, type MediaCategory, useAppSettings} from '@/lib/settings';
import {openRuntimeLicensesWindow, startOnboardingFromSettings} from '@/lib/windows';
import {AboutSettings, getAboutSearchDetails} from './components/AboutSettings';
import {GeneralSettings} from './components/GeneralSettings';
import {MediaSettings} from './components/MediaSettings';
import {SHORTCUT_LIST, ShortcutsSettings} from './components/ShortcutsSettings';
import {settingsTabs, tabIcons, tabIconColors, tabTranslationKeys, mediaDescriptionKeys, matchesSearch, type SettingsTab} from './utils';

export function SettingsScreen() {
  const {t} = useTranslation('settings');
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
      return getAboutSearchDetails((key) => t(key)).join(' ');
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
                    onDesktopNotificationsChange={(enabled) => updateGeneral({desktopNotifications: enabled})}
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