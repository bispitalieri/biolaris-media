import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {open} from '@tauri-apps/plugin-shell';
import {loadAppSettings} from '../lib/settings';
import {SettingsScreen} from '../screens/SettingsScreen';

const updateSettingsMock = vi.hoisted(() => vi.fn());

vi.mock('@tauri-apps/api/core', () => ({isTauri: () => false}));
vi.mock('@tauri-apps/plugin-shell', () => ({open: vi.fn()}));
vi.mock('@tauri-apps/plugin-autostart', () => ({
  disable: vi.fn(),
  enable: vi.fn(),
  isEnabled: vi.fn(),
}));
vi.mock('../lib/windows', () => ({
  openRuntimeLicensesWindow: vi.fn(),
  startOnboardingFromSettings: vi.fn(),
}));
vi.mock('../lib/updater', () => ({
  useUpdater: () => ({
    stage: 'idle',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: null,
    downloadSpeed: 0,
    result: null,
    error: '',
    checkForUpdates: vi.fn(),
    installUpdate: vi.fn(),
  }),
}));
vi.mock('../lib/settings', async () => {
  const actual = await vi.importActual<typeof import('../lib/settings')>('../lib/settings');
  return {
    ...actual,
    useAppSettings: () => ({
      settings: actual.loadAppSettings(),
      updateSettings: updateSettingsMock,
    }),
  };
});

const translations: Record<string, string> = {
  settingsSearchPlaceholder: 'Cerca nelle impostazioni...',
  settingsNoSearchResults: 'Nessuna impostazione corrisponde alla ricerca.',
  settingsCategories: 'Categorie delle impostazioni',
  settingsTabGeneral: 'Generale',
  settingsTabShortcuts: 'Scorciatoie',
  settingsTabImages: 'Immagini',
  settingsTabAudio: 'Audio',
  settingsTabVideos: 'Video',
  settingsTabPdf: 'PDF',
  settingsTabAbout: 'Informazioni',
  settingsGeneralDescription: 'Lingua, aspetto e avvio',
  settingsAboutDescription: 'Dettagli del progetto',
  aboutResourcesTitle: 'Risorse e supporto',
  aboutResourcesDescription: 'Link ufficiali e documentazione',
  aboutRateTitle: 'Valuta su GitHub',
  aboutRateDescription: 'Aggiungi una stella al repository',
  aboutRepositoryTitle: 'Repository GitHub',
  aboutRepositoryDescription: 'Codice sorgente',
  aboutPrivacyTitle: 'Privacy e sicurezza',
  aboutPrivacyDescription: 'Uso della rete',
  aboutTechnicalTitle: 'Limitazioni note',
  aboutTechnicalDescription: 'Note tecniche',
  aboutPdfTitle: 'PDF cifrati non supportati',
  aboutPdfDescription: 'I PDF devono essere leggibili e non cifrati.',
  settingsRuntimeLicenses: 'Componenti di terze parti',
  settingsRuntimeLicensesDescription: 'Licenze dei componenti inclusi.',
  settingsShowRuntimeLicenses: 'Visualizza licenze',
  settingsDesktopOnly: 'Disponibile nell’app desktop.',
  aboutLinkOpenError: 'Impossibile aprire il link.',
  settingsShortcutsDescription: 'Scorciatoie da tastiera',
  settingsTheme: 'Tema',
  settingsThemeDescription: 'Scegli l’aspetto dell’applicazione.',
  themeSystem: 'Segui il sistema',
  themeLight: 'Chiaro',
  themeDark: 'Scuro',
  settingsAccentColor: 'Colore di accento',
  settingsAccentColorDescription: 'Scegli il colore di evidenziazione usato nell’interfaccia.',
  settingsAccentColorPreset: 'Colore di accento {{color}}',
  settingsAccentColorCustom: 'Scegli un colore di accento personalizzato',
  settingsAccentColorReset: 'Ripristina',
  language: 'Lingua',
  settingsLanguageDescription: 'Lingua usata nell’interfaccia.',
  settingsDefaultOutputFormat: 'Formato di output predefinito',
  settingsDefaultOutputFormatDescription: 'Formato iniziale per {{category}}',
  settingsQualityByFormat: 'Qualità per formato',
  settingsQualityByFormatDescription: 'Valore predefinito per il formato scelto.',
  settingsQualityForFormat: 'Qualità predefinita per {{format}}',
  settingsSavedAutomatically: 'Le modifiche vengono salvate automaticamente',
  licenseNoticeCopyright: 'Copyright',
  licenseNoticeTerms: 'Termini',
  licenseNoticeLink: 'Licenza',
};

vi.mock('react-i18next', async () => {
  const actual = await vi.importActual<typeof import('react-i18next')>('react-i18next');
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, values?: Record<string, string>) => (translations[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, name: string) => values?.[name] ?? ''),
    }),
  };
});

describe('SettingsScreen', () => {
  it('updates the accent color from presets and the custom picker', () => {
    updateSettingsMock.mockClear();
    render(<SettingsScreen />);

    fireEvent.click(screen.getByRole('button', {name: 'Colore di accento #bf5af2'}));
    const presetUpdate = updateSettingsMock.mock.calls[updateSettingsMock.mock.calls.length - 1]?.[0];
    expect(presetUpdate?.(loadAppSettings()).general.accentColor).toBe('#bf5af2');

    fireEvent.change(screen.getByLabelText('Scegli un colore di accento personalizzato'), {target: {value: '#eeddcc'}});
    const customUpdate = updateSettingsMock.mock.calls[updateSettingsMock.mock.calls.length - 1]?.[0];
    expect(customUpdate?.(loadAppSettings()).general.accentColor).toBe('#eeddcc');
  });

  it('filters categories and nested format controls as the search changes', () => {
    render(<SettingsScreen />);

    const search = screen.getByRole('textbox', {name: 'Cerca nelle impostazioni...'});
    fireEvent.change(search, {target: {value: 'tema'}});
    expect(screen.getByRole('tab', {name: 'Generale'})).toBeInTheDocument();
    expect(screen.queryByRole('tab', {name: 'Immagini'})).not.toBeInTheDocument();
    expect(screen.getByRole('group', {name: 'Tema'})).toBeInTheDocument();

    fireEvent.change(search, {target: {value: 'webp'}});
    expect(screen.getByRole('tab', {name: 'Immagini'})).toBeInTheDocument();
    expect(screen.getByRole('slider', {name: 'Qualità predefinita per WEBP'})).toBeInTheDocument();
    expect(screen.queryByRole('slider', {name: 'Qualità predefinita per JPG'})).not.toBeInTheDocument();
  });

  it('indexes translated information entries and opens resource links externally', async () => {
    render(<SettingsScreen />);

    const search = screen.getByRole('textbox', {name: 'Cerca nelle impostazioni...'});
    fireEvent.change(search, {target: {value: 'cifrati'}});
    expect(screen.getByRole('tab', {name: 'Informazioni'})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'PDF cifrati non supportati'})).toBeInTheDocument();
    expect(screen.queryByRole('tab', {name: 'Generale'})).not.toBeInTheDocument();

    fireEvent.change(search, {target: {value: 'informazioni'}});
    fireEvent.click(screen.getByRole('button', {name: /Repository GitHub/}));
    expect(open).toHaveBeenCalledWith('https://github.com/bispitalieri/biolaris-media');
  });

  it('places runtime licenses in the information section', () => {
    render(<SettingsScreen />);

    fireEvent.change(screen.getByRole('textbox', {name: 'Cerca nelle impostazioni...'}), {target: {value: 'licenze'}});
    expect(screen.getByRole('tab', {name: 'Informazioni'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Visualizza licenze'})).toBeDisabled();
    expect(screen.queryByRole('tab', {name: 'Generale'})).not.toBeInTheDocument();
  });
});
