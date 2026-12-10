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
import {SettingsScreen} from './screens/settings';
import {RuntimeLicensesScreen} from './screens/RuntimeLicensesScreen';
import Sidebar from "./components/Sidebar.tsx";
import {OnboardingScreen, isOnboardingComplete, resetOnboarding} from './screens/OnboardingScreen';
import TitleBar from './components/TitleBar';
import {NotificationBell, NotificationCenterProvider} from './components/SystemNotificationCenter';
import {useTranslation} from 'react-i18next';
import {APP_NOTIFICATION_NAVIGATE_EVENT, type NotificationTarget} from '@/lib/notifications';

const pageTitleKeys = {
  '/convert': 'convertTitle',
  '/compress': 'compressTitle',
  '/crop': 'cropTitle',
  '/remove-background': 'removeBackgroundTitle',
  '/vectorize': 'vectorizeTitle',
  '/slideshow': 'slideshowTitle',
  '/combine-videos': 'combineVideosTitle',
  '/combine-pdfs': 'combinePdfsTitle',
  '/images-to-pdf': 'imagesToPdfTitle',
  '/split-pdfs': 'splitPdfsTitle',
  '/organize-pages': 'organizePagesTitle',
  '/merge-audio': 'mergeAudioTitle',
  '/split-by-chapter': 'splitByChapterTitle',
  '/download-video': 'downloadVideoTitle',
  '/app-icon': 'appIconTitle',
  '/licenses': 'runtimeLicensesTitle',
} as const;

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
    if (!focusTarget || location.pathname !== focusTarget.route) return;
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
  const isSettingsWindow = new URLSearchParams(location.search).get('window') === 'settings';
  const isRuntimeLicensesWindow = new URLSearchParams(location.search).get('window') === 'licenses';
  const forceOnboarding = new URLSearchParams(location.search).get('onboarding') === '1';
  const [showOnboarding, setShowOnboarding] = useState(forceOnboarding || !isOnboardingComplete());
  const titleKey = isSettingsWindow
    ? 'settingsTitle'
    : isRuntimeLicensesWindow
      ? 'runtimeLicensesTitle'
      : showOnboarding
        ? 'welcome.title'
        : pageTitleKeys[location.pathname as keyof typeof pageTitleKeys] ?? 'convertTitle';
  const title = titleKey === 'welcome.title'
    ? tOnboarding('welcome.title')
    : t(titleKey);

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
    <NotificationCenterProvider route={location.pathname}>
      <div className="flex h-screen flex-col overflow-hidden">
        <TitleBar
          title={title}
          maximizable={!isRuntimeLicensesWindow}
          actions={!isSettingsWindow && !isRuntimeLicensesWindow && !showOnboarding ? <NotificationBell key={location.pathname} /> : undefined}
        />
        {showOnboarding ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <OnboardingScreen onComplete={() => setShowOnboarding(false)} />
          </div>
        ) : isSettingsWindow ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <SettingsScreen />
          </div>
        ) : isRuntimeLicensesWindow ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <RuntimeLicensesScreen />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <NavigationListener />
            <Sidebar />
            <main className="app-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-5xl px-8 py-8">
                <Routes>
                  <Route path="/" element={<Navigate to="/convert" replace/>}/>
                  <Route path="/licenses" element={<RuntimeLicensesScreen/>}/>
                  <Route path="/convert" element={<ConvertScreen/>}/>
                  <Route path="/compress" element={<CompressScreen/>}/>
                  <Route path="/crop" element={<CropScreen/>}/>
                  <Route path="/remove-background" element={<RemoveBackgroundScreen/>}/>
                  <Route path="/vectorize" element={<VectorizeScreen/>}/>
                  <Route path="/slideshow" element={<SlideshowScreen/>}/>
                  <Route path="/combine-videos" element={<CombineVideosScreen/>}/>
                  <Route path="/combine-pdfs" element={<CombinePdfsScreen/>}/>
                  <Route path="/images-to-pdf" element={<ImagesToPdfScreen/>}/>
                  <Route path="/split-pdfs" element={<SplitPdfsScreen/>}/>
                  <Route path="/organize-pages" element={<OrganizePagesScreen/>}/>
                  <Route path="/merge-audio" element={<MergeAudioScreen/>}/>
                  <Route path="/split-by-chapter" element={<SplitByChapterScreen/>}/>
                  <Route path="/download-video" element={<DownloadVideoScreen/>}/>
                  <Route path="/app-icon" element={<AppIconScreen/>}/>
                </Routes>
                <p className="mt-8 text-center text-xs text-zinc-600">
                  {t('privacyNote')}
                </p>
              </div>
          </main>
          </div>
        )}
      </div>
    </NotificationCenterProvider>
  );
}
