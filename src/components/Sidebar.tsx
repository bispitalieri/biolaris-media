import {useEffect, useRef, useState} from 'react';
import type {KeyboardEvent, PointerEvent as ReactPointerEvent} from 'react';
import {NavLink} from 'react-router-dom';
import {isTauri} from '@tauri-apps/api/core';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
  faArrowRightArrowLeft,
  faBezierCurve,
  faBookOpen,
  faCompressAlt,
  faCropSimple,
  faDownload,
  faEraser,
  faGear,
  faIcons,
  faImage,
  faImages,
  faLayerGroup,
  faObjectGroup,
  faScissors,
  faTableList,
  faWaveSquare,
} from '@fortawesome/free-solid-svg-icons';
import {useTranslation} from 'react-i18next';
import {openSettingsWindow} from '../lib/windows';
import {useUpdater} from '../lib/updater';
import packageJson from '../../package.json';
import appIcon from '../../src-tauri/icons/icon.png';

const SIDEBAR_MIN_WIDTH = 64;
const SIDEBAR_MAX_WIDTH = 256;
const SIDEBAR_STEP = 16;
const SIDEBAR_LABELS_MIN_WIDTH = 112;
const SIDEBAR_STATUS_MIN_WIDTH = 248;
const SIDEBAR_WIDTH_KEY = 'biolaris-sidebar-width';

type SidebarLabel =
  | 'convert'
  | 'compress'
  | 'crop'
  | 'combineVideos'
  | 'slideshow'
  | 'appIcon'
  | 'removeBackground'
  | 'vectorize'
  | 'downloadVideo'
  | 'mergeAudio'
  | 'splitByChapter'
  | 'combinePdfs'
  | 'imagesToPdf'
  | 'splitPdfs'
  | 'organizePages';

type SidebarLink = {
  path: string;
  label: SidebarLabel;
  icon: IconDefinition;
  iconColor: string;
};

const mediaLinks: SidebarLink[] = [
  {path: '/convert', label: 'convert', icon: faArrowRightArrowLeft, iconColor: 'text-sky-400'},
  {path: '/compress', label: 'compress', icon: faCompressAlt, iconColor: 'text-amber-400'},
  {path: '/crop', label: 'crop', icon: faCropSimple, iconColor: 'text-orange-400'},
  {path: '/combine-videos', label: 'combineVideos', icon: faLayerGroup, iconColor: 'text-fuchsia-400'},
  {path: '/slideshow', label: 'slideshow', icon: faImages, iconColor: 'text-pink-400'},
  {path: '/app-icon', label: 'appIcon', icon: faIcons, iconColor: 'text-violet-400'},
  {path: '/remove-background', label: 'removeBackground', icon: faEraser, iconColor: 'text-emerald-400'},
  {path: '/vectorize', label: 'vectorize', icon: faBezierCurve, iconColor: 'text-cyan-400'},
  {path: '/download-video', label: 'downloadVideo', icon: faDownload, iconColor: 'text-rose-400'},
];

const audioLinks: SidebarLink[] = [
  {path: '/merge-audio', label: 'mergeAudio', icon: faWaveSquare, iconColor: 'text-teal-400'},
  {path: '/split-by-chapter', label: 'splitByChapter', icon: faBookOpen, iconColor: 'text-lime-400'},
];

const pdfLinks: SidebarLink[] = [
  {path: '/combine-pdfs', label: 'combinePdfs', icon: faObjectGroup, iconColor: 'text-red-400'},
  {path: '/images-to-pdf', label: 'imagesToPdf', icon: faImage, iconColor: 'text-yellow-400'},
  {path: '/split-pdfs', label: 'splitPdfs', icon: faScissors, iconColor: 'text-indigo-400'},
  {path: '/organize-pages', label: 'organizePages', icon: faTableList, iconColor: 'text-purple-400'},
];

function getSavedSidebarWidth() {
  try {
    const savedWidth = Number(window.localStorage.getItem(SIDEBAR_WIDTH_KEY));
    if (Number.isFinite(savedWidth) && savedWidth >= SIDEBAR_MIN_WIDTH && savedWidth <= SIDEBAR_MAX_WIDTH) {
      return savedWidth;
    }
  } catch {
    // Keep the default width when local storage is unavailable.
  }
  return SIDEBAR_MAX_WIDTH;
}

function SidebarLinkItem({link, iconOnly}: Readonly<{link: SidebarLink; iconOnly: boolean}>) {
  const {t} = useTranslation();
  const label = t(link.label);

  return (
    <NavLink
      to={link.path}
      aria-label={label}
      title={label}
      className={({isActive}) => `mb-1 flex w-full min-w-0 items-center rounded-lg py-2 text-sm transition ${iconOnly ? 'justify-center px-0' : 'gap-2 px-3 text-left'} ${isActive ? 'bg-violet-600 text-white!' : 'text-zinc-300 hover:bg-zinc-900'}`}
    >
      {({isActive}) => <>
        <FontAwesomeIcon
          icon={link.icon}
          aria-hidden="true"
          className={`w-4 shrink-0 ${isActive ? 'text-white' : link.iconColor}`}
        />
        {!iconOnly && <span className="min-w-0 truncate">{label}</span>}
      </>}
    </NavLink>
  );
}

const Sidebar = () => {
  const {t} = useTranslation();
  const {update, stage, progress, showUpdate} = useUpdater();
  const [width, setWidth] = useState(getSavedSidebarWidth);
  const sidebarRef = useRef<HTMLElement>(null);
  const iconOnly = width < SIDEBAR_LABELS_MIN_WIDTH;
  const showStatus = width >= SIDEBAR_STATUS_MIN_WIDTH;

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width));
    } catch {
      // Resizing still works for the current session.
    }
  }, [width]);

  const resizeTo = (nextWidth: number) => {
    setWidth(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, nextWidth)));
  };

  const handleResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.buttons !== 1) return;
    const left = sidebarRef.current?.getBoundingClientRect().left ?? 0;
    resizeTo(event.clientX - left);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      resizeTo(width - SIDEBAR_STEP);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      resizeTo(width + SIDEBAR_STEP);
    } else if (event.key === 'Home') {
      event.preventDefault();
      resizeTo(SIDEBAR_MIN_WIDTH);
    } else if (event.key === 'End') {
      event.preventDefault();
      resizeTo(SIDEBAR_MAX_WIDTH);
    }
  };

  const renderLinks = (links: SidebarLink[]) => links
    .filter((link) => link.path !== '/organize-pages' || isTauri())
    .map((link) => <SidebarLinkItem key={link.path} link={link} iconOnly={iconOnly}/>);

  return (
    <aside
      ref={sidebarRef}
      className="app-sidebar sticky top-0 flex h-full min-h-0 shrink-0 flex-col overflow-visible"
      style={{width}}
    >
      <div className={`flex min-w-0 shrink-0 items-center py-6 ${iconOnly ? 'justify-center px-2' : 'gap-3 px-6'}`}>
        <img src={appIcon} alt="" className="h-10 w-10 shrink-0 rounded-xl object-contain"/>
        {!iconOnly && <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight">Biolaris Media</h1>
          <p className="truncate text-xs text-zinc-500" title={t('local')}>{t('local')}</p>
        </div>}
      </div>
      <nav className={`app-scrollbar min-h-0 flex-1 overflow-y-auto ${iconOnly ? 'px-2' : 'px-3'}`}>
        {!iconOnly && <div className="mb-2 truncate px-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">{t('media')}</div>}
        {renderLinks(mediaLinks)}
        {!iconOnly && <div className="mb-2 mt-4 truncate px-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">{t('audio')}</div>}
        {renderLinks(audioLinks)}
        {!iconOnly && <div className="mb-2 mt-4 truncate px-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">{t('pdf')}</div>}
        {renderLinks(pdfLinks)}
      </nav>
      <div className={`mt-auto min-w-0 shrink-0 py-4 ${iconOnly ? 'space-y-2 px-2' : 'space-y-3 px-3'}`}>
        <button
          type="button"
          onClick={() => void openSettingsWindow()}
          aria-label={t('settings')}
          title={t('settings')}
          className={`flex w-full min-w-0 items-center rounded-lg py-2 text-sm text-zinc-300 transition hover:bg-zinc-900 hover:text-white ${iconOnly ? 'justify-center px-0' : 'gap-2 px-3 text-left'}`}
        >
          <FontAwesomeIcon icon={faGear} aria-hidden="true" className="w-4 shrink-0 text-zinc-400"/>
          {!iconOnly && <span className="min-w-0 truncate">{t('settings')}</span>}
        </button>
        {showStatus && <div className="flex min-w-0 items-center justify-between gap-2 px-3">
          <span className="inline-block min-w-0 max-w-[45%] truncate rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400" title={t('offline')}>{t('offline')}</span>
          <button
            type="button"
            onClick={showUpdate}
            aria-label={update ? t('updateVersionBadge', {version: update.version}) : `Version ${packageJson.version}`}
            title={update ? t('updateVersionBadge', {version: update.version}) : `Version ${packageJson.version}`}
            className={`inline-block min-w-0 max-w-[50%] truncate rounded-full border px-3 py-1 text-xs transition ${update ? 'border-violet-500/50 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20' : 'border-zinc-800 text-zinc-500'}`}
          >
            {stage === 'downloading' ? `${progress.toFixed(0)}%` : update ? `v${packageJson.version} · ${t('updateBadgeNew')}` : `v${packageJson.version}`}
          </button>
        </div>}
      </div>
      <div
        role="separator"
        aria-label={t('sidebarResize')}
        aria-orientation="vertical"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={width}
        tabIndex={0}
        onKeyDown={handleResizeKeyDown}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={handleResizePointerMove}
        className="group absolute inset-y-0 -right-1 z-10 flex w-3 cursor-col-resize items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400"
      >
        <span className="h-full w-px bg-transparent transition-colors group-hover:bg-violet-400/70 group-focus-visible:bg-violet-400/70"/>
      </div>
    </aside>
  );
};

export default Sidebar;
