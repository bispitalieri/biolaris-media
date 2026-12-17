import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {open} from '@tauri-apps/plugin-shell';
import {loadAppSettings} from '../lib/settings';
import SettingsScreen from '../screens/settings';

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
vi.mock('@/providers/UpdaterProvider', () => ({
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
  return {...actual};
});

vi.mock('@/providers/SettingsProvider', async () => {
  const actual = await vi.importActual<typeof import('../lib/settings')>('../lib/settings');
  return {
    useAppSettings: () => ({
      settings: actual.loadAppSettings(),
      updateSettings: updateSettingsMock,
    }),
  };
});

const translations: Record<string, string> = {
  searchPlaceholder: 'Cerca nelle impostazioni...',
  noSearchResults: 'Nessuna impostazione corrisponde alla ricerca.',
  categories: 'Categorie delle impostazioni',
  tabGeneral: 'Generale',
  tabShortcuts: 'Scorciatoie',
  tabImages: 'Immagini',
  tabAudio: 'Audio',
  tabVideos: 'Video',
  tabPdf: 'PDF',
  tabAbout: 'Informazioni',
  generalDescription: 'Lingua, aspetto e avvio',
  aboutDescription: 'Dettagli del progetto',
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
  runtimeLicenses: 'Componenti di terze parti',
  runtimeLicensesDescription: 'Licenze dei componenti inclusi.',
  showRuntimeLicenses: 'Visualizza licenze',
  desktopOnly: 'Disponibile nell’app desktop.',
  aboutLinkOpenError: 'Impossibile aprire il link.',
  shortcutsDescription: 'Scorciatoie da tastiera',
  theme: 'Tema',
  themeDescription: 'Scegli l’aspetto dell’applicazione.',
  themeSystem: 'Segui il sistema',
  themeLight: 'Chiaro',
  themeDark: 'Scuro',
  accentColor: 'Colore di accento',
  accentColorDescription: 'Scegli il colore di evidenziazione usato nell’interfaccia.',
  accentColorPreset: 'Colore di accento {{color}}',
  accentColorCustom: 'Scegli un colore di accento personalizzato',
  accentColorReset: 'Ripristina',
  language: 'Lingua',
  languageDescription: 'Lingua usata nell’interfaccia.',
  languageSystem: 'Segui la lingua di sistema',
  defaultOutputFormat: 'Formato di output predefinito',
  defaultOutputFormatDescription: 'Formato iniziale per {{category}}',
  qualityByFormat: 'Qualità per formato',
  qualityByFormatDescription: 'Valore predefinito per il formato scelto.',
  qualityForFormat: 'Qualità predefinita per {{format}}',
  savedAutomatically: 'Le modifiche vengono salvate automaticamente',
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
  it('lets the user follow the system language or choose an available language', () => {
    updateSettingsMock.mockClear();
    render(<SettingsScreen />);

    const languageSelect = screen.getByRole('combobox', {name: 'Lingua'});
    expect(languageSelect).toHaveValue('system');
    expect(screen.getByRole('option', {name: 'Segui la lingua di sistema'})).toHaveValue('system');
    expect(screen.getByRole('option', {name: 'Italiano'})).toHaveValue('it');

    fireEvent.change(languageSelect, {target: {value: 'system'}});
    const update = updateSettingsMock.mock.calls[updateSettingsMock.mock.calls.length - 1]?.[0];
    expect(update?.(loadAppSettings()).general.language).toBe('system');
  });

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
    expect(open).toHaveBeenCalledWith('https://github.com/bispitalieri/buvexa');
  });

  it('places runtime licenses in the information section', () => {
    render(<SettingsScreen />);

    fireEvent.change(screen.getByRole('textbox', {name: 'Cerca nelle impostazioni...'}), {target: {value: 'licenze'}});
    expect(screen.getByRole('tab', {name: 'Informazioni'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Visualizza licenze'})).toBeDisabled();
    expect(screen.queryByRole('tab', {name: 'Generale'})).not.toBeInTheDocument();
  });
});
