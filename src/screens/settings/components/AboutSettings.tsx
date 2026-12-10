import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faArrowUpRightFromSquare, faBookOpen, faBug, faCode, faDownload, faFolderOpen, faGear, faGlobe, faImage, faLock, faMicrochip, faScaleBalanced, faShieldHalved, faStar, faTriangleExclamation, faUser, faWifi} from '@fortawesome/free-solid-svg-icons';
import {isTauri} from '@tauri-apps/api/core';
import {useTranslation} from 'react-i18next';
import {settingsCardClass, matchesSearch} from '../utils';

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

export type AboutTextKey =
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

export function getAboutSearchDetails(t: (key: AboutTextKey) => string) {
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

export function AboutSettings({searchQuery, runtimeLicensesOpenError, externalLinkOpenError, onShowRuntimeLicenses, onOpenExternalLink}: Readonly<{
  searchQuery: string;
  runtimeLicensesOpenError: boolean;
  externalLinkOpenError: boolean;
  onShowRuntimeLicenses: () => Promise<void>;
  onOpenExternalLink: (url: string) => Promise<void>;
}>) {
  const {t} = useTranslation('settings');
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
      {(visibleResources.length > 0 || showLicenses) && <section className={settingsCardClass}>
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
  const {t} = useTranslation('settings');
  return (
    <section className={settingsCardClass}>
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