import {useEffect, useRef, useState} from 'react';
import {Route, Routes, Navigate, useLocation, useNavigate} from 'react-router-dom';
import {ConvertScreen} from '@/screens/convert/ConvertScreen.tsx';
import {CompressScreen} from '@/screens/compress';
import {CropScreen} from './screens/CropScreen';
import {SlideshowScreen} from './screens/SlideshowScreen';
import {CombineVideosScreen} from './screens/CombineVideosScreen';
import {CombinePdfsScreen} from './screens/CombinePdfsScreen';
import {ImagesToPdfScreen} from './screens/ImagesToPdfScreen';
import {SplitPdfsScreen} from './screens/SplitPdfsScreen';
import {OrganizePagesScreen} from './screens/OrganizePagesScreen';
import {MergeAudioScreen} from './screens/MergeAudioScreen';
import {SplitByChapterScreen} from './screens/SplitByChapterScreen';
import {AppIconScreen} from './screens/AppIconScreen';
import {VectorizeScreen} from './screens/VectorizeScreen';
import {RemoveBackgroundScreen} from './screens/RemoveBackgroundScreen';
import {DownloadVideoScreen} from './screens/DownloadVideoScreen';
import SettingsScreen from './screens/settings';
import {RuntimeLicensesScreen} from './screens/RuntimeLicensesScreen';
import Sidebar from "./components/Sidebar.tsx";
import {OnboardingScreen, isOnboardingComplete, resetOnboarding} from './screens/OnboardingScreen';
import TitleBar from './components/TitleBar';
import {NotificationBell} from './components/NotificationBell';
import {SystemNotificationCenterProvider} from '@/providers/SystemNotificationCenterProvider';
import {useTranslation} from 'react-i18next';
import {APP_NOTIFICATION_NAVIGATE_EVENT, type NotificationTarget} from '@/lib/notifications';

const appRoutes = [
  {path: '/convert', titleKey: 'convertTitle', element: <ConvertScreen/>},
  {path: '/compress', titleKey: 'compressTitle', element: <CompressScreen/>},
  {path: '/crop', titleKey: 'cropTitle', element: <CropScreen/>},
  {path: '/remove-background', titleKey: 'removeBackgroundTitle', element: <RemoveBackgroundScreen/>},
  {path: '/vectorize', titleKey: 'vectorizeTitle', element: <VectorizeScreen/>},
  {path: '/slideshow', titleKey: 'slideshowTitle', element: <SlideshowScreen/>},
  {path: '/combine-videos', titleKey: 'combineVideosTitle', element: <CombineVideosScreen/>},
  {path: '/combine-pdfs', titleKey: 'combinePdfsTitle', element: <CombinePdfsScreen/>},
  {path: '/images-to-pdf', titleKey: 'imagesToPdfTitle', element: <ImagesToPdfScreen/>},
  {path: '/split-pdfs', titleKey: 'splitPdfsTitle', element: <SplitPdfsScreen/>},
  {path: '/organize-pages', titleKey: 'organizePagesTitle', element: <OrganizePagesScreen/>},
  {path: '/merge-audio', titleKey: 'mergeAudioTitle', element: <MergeAudioScreen/>},
  {path: '/split-by-chapter', titleKey: 'splitByChapterTitle', element: <SplitByChapterScreen/>},
  {path: '/download-video', titleKey: 'downloadVideoTitle', element: <DownloadVideoScreen/>},
  {path: '/app-icon', titleKey: 'appIconTitle', element: <AppIconScreen/>},
  {path: '/licenses', titleKey: 'runtimeLicensesTitle', element: <RuntimeLicensesScreen/>},
] as const;

const pageTitleKeys: Record<string, typeof appRoutes[number]['titleKey']> = Object.fromEntries(
  appRoutes.map(({path, titleKey}) => [path, titleKey]),
);

const ONBOARDING_START_EVENT = 'biolaris-start-onboarding';

function NavigationListener() {
  const navigate = useNavigate();
  const location = useLocation();
  const ref = useRef(navigate);
  ref.current = navigate;
  const [focusTarget, setFocusTarget] = useState<NotificationTarget | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as {path: string};
      if (detail?.path) {
        void ref.current(detail.path, {replace: true});
      }
    };
    const handleNotificationNavigate = (event: Event) => {
      const {detail} = event as CustomEvent<NotificationTarget>;
      if (!detail?.route) return;
      setFocusTarget(detail);
      void ref.current(detail.route);
    };
    window.addEventListener('tauri-navigate', handler);
    window.addEventListener(APP_NOTIFICATION_NAVIGATE_EVENT, handleNotificationNavigate);
    return () => {
      window.removeEventListener('tauri-navigate', handler);
      window.removeEventListener(APP_NOTIFICATION_NAVIGATE_EVENT, handleNotificationNavigate);
    };
  }, []);

  useEffect(() => {
    if (location.pathname !== focusTarget?.route) return;
    const frame = window.requestAnimationFrame(() => {
      const content = document.querySelector<HTMLElement>('main.app-scrollbar');
      const queueItem = focusTarget.sourcePath
        ? Array.from(content?.querySelectorAll<HTMLElement>('[data-notification-path]') ?? [])
          .find((element) => element.dataset.notificationPath === focusTarget.sourcePath)
        : undefined;
      const target = queueItem ?? content?.querySelector<HTMLElement>('[role="alert"]');
      if (target) {
        target.scrollIntoView({behavior: 'smooth', block: 'center'});
        if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
        target.focus({preventScroll: true});
      } else {
        content?.scrollTo({top: 0, behavior: 'smooth'});
      }
      setFocusTarget(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTarget, location.pathname]);

  return null;
}

export default function App() {
  const {t} = useTranslation('common');
  const {t: tOnboarding} = useTranslation('onboarding');
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const windowMode = searchParams.get('window');
  const isSettingsWindow = windowMode === 'settings';
  const isRuntimeLicensesWindow = windowMode === 'licenses';
  const forceOnboarding = searchParams.get('onboarding') === '1';
  const [showOnboarding, setShowOnboarding] = useState(forceOnboarding || !isOnboardingComplete());
  let titleKey: typeof appRoutes[number]['titleKey'] | 'settingsTitle' | 'welcome.title';
  if (isSettingsWindow) titleKey = 'settingsTitle';
  else if (isRuntimeLicensesWindow) titleKey = 'runtimeLicensesTitle';
  else if (showOnboarding) titleKey = 'welcome.title';
  else titleKey = pageTitleKeys[location.pathname] ?? 'convertTitle';
  let title: string;
  if (titleKey === 'welcome.title') title = tOnboarding('welcome.title');
  else title = t(titleKey);

  let pageContent;
  if (showOnboarding) {
    pageContent = (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <OnboardingScreen onComplete={() => setShowOnboarding(false)} />
      </div>
    );
  } else if (isSettingsWindow) {
    pageContent = (
      <div className="min-h-0 flex-1 overflow-hidden">
        <SettingsScreen />
      </div>
    );
  } else if (isRuntimeLicensesWindow) {
    pageContent = (
      <div className="min-h-0 flex-1 overflow-hidden">
        <RuntimeLicensesScreen />
      </div>
    );
  } else {
    pageContent = (
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationListener />
        <Sidebar />
        <main className="app-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-8 py-8">
            <Routes>
              <Route path="/" element={<Navigate to="/convert" replace/>}/>
              {appRoutes.map(({path, element}) => <Route key={path} path={path} element={element}/>) }
              <Route path="*" element={<Navigate to="/convert" replace/>}/>
            </Routes>
            <p className="mt-8 text-center text-xs text-zinc-600">
              {t('privacyNote')}
            </p>
          </div>
        </main>
      </div>
    );
  }

  useEffect(() => {
    if (forceOnboarding && showOnboarding) {
      // Clear the flag so it doesn't persist on reload
      const url = new URL(window.location.href);
      url.searchParams.delete('onboarding');
      window.history.replaceState({}, '', url.toString());
    }
  }, [forceOnboarding, showOnboarding]);

  useEffect(() => {
    const handleOnboardingStart = () => {
      resetOnboarding();
      setShowOnboarding(true);
    };
    const handleWindowMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data === ONBOARDING_START_EVENT) {
        handleOnboardingStart();
      }
    };

    window.addEventListener(ONBOARDING_START_EVENT, handleOnboardingStart);
    window.addEventListener('message', handleWindowMessage);
    return () => {
      window.removeEventListener(ONBOARDING_START_EVENT, handleOnboardingStart);
      window.removeEventListener('message', handleWindowMessage);
    };
  }, []);

  return (
    <SystemNotificationCenterProvider route={location.pathname}>
      <div className="flex h-screen flex-col overflow-hidden">
        <TitleBar
          title={title}
          maximizable={!isRuntimeLicensesWindow}
          actions={!isSettingsWindow && !isRuntimeLicensesWindow && !showOnboarding ? <NotificationBell key={location.pathname} /> : undefined}
        />
        {pageContent}
      </div>
    </SystemNotificationCenterProvider>
  );
}
