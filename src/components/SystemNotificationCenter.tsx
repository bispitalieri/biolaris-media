import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faBell, faCheck, faCircleExclamation, faInfoCircle, faSpinner, faTriangleExclamation, faXmark} from '@fortawesome/free-solid-svg-icons';
import {createPortal} from 'react-dom';
import {useTranslation} from 'react-i18next';
import {APP_JOB_PROGRESS_EVENT, APP_NOTIFICATION_BATCH_SIZE_EVENT, APP_NOTIFICATION_EVENT, APP_NOTIFICATION_NAVIGATE_EVENT, APP_NOTIFICATION_TARGET_EVENT, clearJobNotificationTarget, createAppNotificationId, getJobNotificationTarget, type AppNotification, type NotificationTarget} from '@/lib/notifications';
import type {JobUpdate} from '@/lib/media';

const appearance = {
  success: {icon: faCheck, color: 'text-emerald-300', border: 'border-emerald-700/60'},
  error: {icon: faCircleExclamation, color: 'text-red-300', border: 'border-red-700/60'},
  warning: {icon: faTriangleExclamation, color: 'text-amber-300', border: 'border-amber-700/60'},
  info: {icon: faInfoCircle, color: 'text-blue-300', border: 'border-blue-700/60'},
} as const;
const TOAST_DURATION = 1_500;

type PendingBatch = {
  id: string;
  total: number;
  jobs: Record<string, JobUpdate>;
  notificationId: number;
};

type NotificationContextValue = {
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: () => void;
  dismissNotification: (id: number) => void;
  clearNotifications: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('Notification components must be rendered inside NotificationCenterProvider');
  return context;
}

export function NotificationCenterProvider({children, route}: Readonly<{children: ReactNode; route: string}>) {
  const {t} = useTranslation('notification');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [pendingBatches, setPendingBatches] = useState<Record<string, PendingBatch>>({});
  const [unreadCount, setUnreadCount] = useState(0);
  const timers = useRef(new Map<number, number>());
  const notificationsRef = useRef(notifications);
  const progressUpdates = useRef(new Map<string, JobUpdate>());
  const batchSizes = useRef(new Map<string, number>());
  const translate = useRef(t);
  notificationsRef.current = notifications;
  translate.current = t;

  useEffect(() => {
    notificationsRef.current.forEach(({jobId}) => {
      if (jobId) clearJobNotificationTarget(jobId);
    });
    setNotifications([]);
    setToasts([]);
    setPendingBatches({});
    setUnreadCount(0);
    progressUpdates.current.clear();
    batchSizes.current.clear();
    timers.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    timers.current.clear();
  }, [route]);

  useEffect(() => {
    const updatePendingBatch = (update: JobUpdate, target = getJobNotificationTarget(update.id)) => {
      const batchId = target?.batchId ?? update.id;
      const targetSize = target?.batchId
        ? batchSizes.current.get(target.batchId) ?? target.batchSize ?? 1
        : target?.batchSize ?? 1;
      const total = Math.max(0, targetSize);
      setPendingBatches((current) => {
        const next = {...current};
        const previousBatchId = Object.keys(next).find((key) => next[key]?.jobs[update.id]);
        if (previousBatchId && previousBatchId !== batchId) {
          const previousBatch = next[previousBatchId];
          if (previousBatch) {
            const previousJobs = {...previousBatch.jobs};
            delete previousJobs[update.id];
            if (Object.keys(previousJobs).length === 0) delete next[previousBatchId];
            else next[previousBatchId] = {...previousBatch, jobs: previousJobs};
          }
        }

        const batch = next[batchId];
        if (!batch && update.status !== 'running' && total <= 1) return next;
        const jobs = {...batch?.jobs, [update.id]: update};
        const completedJobs = Object.values(jobs).filter((job) => job.status !== 'running').length;
        const batchTotal = total || batch?.total || 0;
        if (batchTotal === 0 || completedJobs >= batchTotal) {
          delete next[batchId];
          return next;
        }
        next[batchId] = {
          id: batchId,
          total: batchTotal,
          jobs,
          notificationId: batch?.notificationId ?? createAppNotificationId(),
        };
        return next;
      });
    };

    const dismissToast = (id: number) => {
      const timeoutId = timers.current.get(id);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      timers.current.delete(id);
      setToasts((current) => current.filter((notification) => notification.id !== id));
    };

    const handleNotification = (event: Event) => {
      const {detail} = event as CustomEvent<AppNotification>;
      setNotifications((current) => [detail, ...current.filter((notification) => notification.id !== detail.id)]);
      setUnreadCount((current) => current + 1);
      setToasts((current) => {
        const replaced = detail.jobId
          ? current.filter((notification) => notification.jobId === detail.jobId)
          : [];
        replaced.forEach(({id}) => {
          const timeoutId = timers.current.get(id);
          if (timeoutId !== undefined) window.clearTimeout(timeoutId);
          timers.current.delete(id);
        });
        return [
          ...current.filter((notification) => notification.jobId !== detail.jobId || !detail.jobId),
          detail,
        ];
      });

      if (detail.kind !== 'pending') {
        timers.current.set(detail.id, window.setTimeout(() => dismissToast(detail.id), TOAST_DURATION));
      }
    };

    const handleJobProgress = (event: Event) => {
      const {detail: update} = event as CustomEvent<JobUpdate>;
      const target = getJobNotificationTarget(update.id);
      progressUpdates.current.set(update.id, update);
      updatePendingBatch(update, target);
      if (update.status !== 'running' && target?.batchId) {
        progressUpdates.current.delete(update.id);
      }
    };

    const handleNotificationTarget = (event: Event) => {
      const {detail} = event as CustomEvent<{jobId: string; target: NotificationTarget}>;
      if (detail.target.batchId && detail.target.batchSize !== undefined) {
        batchSizes.current.set(detail.target.batchId, detail.target.batchSize);
      }
      const update = progressUpdates.current.get(detail.jobId);
      if (update) {
        updatePendingBatch(update, detail.target);
        if (update.status !== 'running' && detail.target.batchId) {
          progressUpdates.current.delete(detail.jobId);
        }
      }
    };

    const handleBatchSize = (event: Event) => {
      const {detail} = event as CustomEvent<{batchId: string; size: number}>;
      batchSizes.current.set(detail.batchId, detail.size);
      setPendingBatches((current) => {
        const batch = current[detail.batchId];
        if (!batch) return current;
        const completedJobs = Object.values(batch.jobs).filter((job) => job.status !== 'running').length;
        if (detail.size === 0 || completedJobs >= detail.size) {
          const next = {...current};
          delete next[detail.batchId];
          return next;
        }
        return {...current, [detail.batchId]: {...batch, total: detail.size}};
      });
    };

    window.addEventListener(APP_NOTIFICATION_EVENT, handleNotification);
    window.addEventListener(APP_JOB_PROGRESS_EVENT, handleJobProgress);
    window.addEventListener(APP_NOTIFICATION_TARGET_EVENT, handleNotificationTarget);
    window.addEventListener(APP_NOTIFICATION_BATCH_SIZE_EVENT, handleBatchSize);
    return () => {
      window.removeEventListener(APP_NOTIFICATION_EVENT, handleNotification);
      window.removeEventListener(APP_JOB_PROGRESS_EVENT, handleJobProgress);
      window.removeEventListener(APP_NOTIFICATION_TARGET_EVENT, handleNotificationTarget);
      window.removeEventListener(APP_NOTIFICATION_BATCH_SIZE_EVENT, handleBatchSize);
      timers.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      timers.current.clear();
    };
  }, []);

  const dismissNotification = (id: number) => {
    const notification = notifications.find((item) => item.id === id);
    if (notification?.jobId) clearJobNotificationTarget(notification.jobId);
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  };

  const clearNotifications = () => {
    notifications.forEach(({jobId}) => {
      if (jobId) clearJobNotificationTarget(jobId);
    });
    setNotifications([]);
  };
  const markAsRead = () => setUnreadCount(0);
  const pendingNotifications: AppNotification[] = Object.values(pendingBatches).map((batch) => {
    const jobs = Object.values(batch.jobs);
    const completed = jobs.filter((job) => job.status !== 'running').length;
    const progress = Math.floor(jobs.reduce((sum, job) => {
      return sum + (job.status === 'running' ? Math.min(job.progress, 100) : 100);
    }, 0) / batch.total);
    return {
      id: batch.notificationId,
      jobId: batch.id,
      kind: 'pending',
      title: t('notificationPendingTitle'),
      body: t('notificationPendingProgress', {progress, completed, total: batch.total}),
      progress,
    };
  });
  const visibleToasts = [...pendingNotifications, ...toasts].sort((first, second) => first.id - second.id);

  return (
    <NotificationContext.Provider value={{notifications, unreadCount, markAsRead, dismissNotification, clearNotifications}}>
      {children}
      <div className="pointer-events-none fixed top-12 right-5 z-50 flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-3">
        {visibleToasts.map((notification) => {
          const isPending = notification.kind === 'pending';
          const style = notification.kind === 'pending'
            ? {icon: faSpinner, color: 'text-blue-300', border: 'border-blue-700/60'}
            : appearance[notification.kind];
          return (
            <div
              key={notification.id}
              role={notification.kind === 'error' ? 'alert' : 'status'}
              aria-live={notification.kind === 'error' ? 'assertive' : 'polite'}
              title={`${notification.title}: ${notification.body}`}
              className={`pointer-events-auto flex min-w-0 items-center gap-3 rounded-xl border ${style.border} bg-zinc-900/95 px-3 py-2 text-zinc-100 shadow-xl backdrop-blur`}
            >
              <FontAwesomeIcon icon={style.icon} className={`${style.color} ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isPending ? (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{notification.title}</p>
                  <p className="truncate text-xs text-zinc-300">{notification.body}</p>
                </div>
              ) : (
                <p className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-semibold">{notification.title}</span>
                  {notification.body && ` · ${notification.body}`}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  const timeoutId = timers.current.get(notification.id);
                  if (timeoutId !== undefined) window.clearTimeout(timeoutId);
                  timers.current.delete(notification.id);
                  const pendingBatchId = notification.kind === 'pending' ? notification.jobId : undefined;
                  if (pendingBatchId) {
                    setPendingBatches((current) => {
                      const next = {...current};
                      delete next[pendingBatchId];
                      return next;
                    });
                  } else {
                    setToasts((current) => current.filter((item) => item.id !== notification.id));
                  }
                }}
                aria-label={t('notificationDismiss')}
                className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}

export function NotificationBell() {
  const {t} = useTranslation('notification');
  const {notifications, unreadCount, markAsRead, dismissNotification, clearNotifications} = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const [inboxPosition, setInboxPosition] = useState<{top: number; right: number} | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const inboxRef = useRef<HTMLElement>(null);

  const updateInboxPosition = useCallback(() => {
    const bounds = bellRef.current?.getBoundingClientRect();
    if (!bounds) return;
    setInboxPosition({
      top: bounds.bottom + 4,
      right: Math.max(8, window.innerWidth - bounds.right),
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setInboxPosition(null);
      return;
    }

    updateInboxPosition();
    window.addEventListener('resize', updateInboxPosition);
    window.addEventListener('scroll', updateInboxPosition, true);
    return () => {
      window.removeEventListener('resize', updateInboxPosition);
      window.removeEventListener('scroll', updateInboxPosition, true);
    };
  }, [isOpen, updateInboxPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (rootRef.current?.contains(event.target) || inboxRef.current?.contains(event.target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggleOpen = () => {
    if (!isOpen) markAsRead();
    setIsOpen((open) => !open);
  };

  const navigateToNotification = (notification: AppNotification) => {
    if (!notification.route) return;
    window.dispatchEvent(new CustomEvent<NotificationTarget>(APP_NOTIFICATION_NAVIGATE_EVENT, {
      detail: {route: notification.route, sourcePath: notification.sourcePath},
    }));
    setIsOpen(false);
  };

  return (
    <div ref={rootRef} className="relative flex h-full items-center">
      <button
        ref={bellRef}
        type="button"
        aria-label={t('notificationBell')}
        aria-expanded={isOpen}
        aria-controls="notification-inbox"
        title={t('notificationBell')}
        onClick={toggleOpen}
        className="relative grid h-10 w-10 place-items-center text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
      >
        <FontAwesomeIcon icon={faBell} aria-hidden="true" className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && inboxPosition && createPortal(
        <section
          ref={inboxRef}
          id="notification-inbox"
          aria-label={t('notificationInboxTitle')}
          style={{top: inboxPosition.top, right: inboxPosition.right}}
          className="fixed z-[9999] right-0 max-h-[calc(100vh-3.5rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-zinc-100 shadow-2xl"
        >
          <header className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">{t('notificationInboxTitle')}</h2>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearNotifications}
                className="text-xs text-zinc-400 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-400"
              >
                {t('notificationClearAll')}
              </button>
            )}
          </header>
          {notifications.length === 0 ? (
            <p className="py-4 text-center text-sm text-zinc-400">{t('notificationEmpty')}</p>
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {notifications.map((notification) => {
                const style = notification.kind === 'pending'
                  ? {icon: faSpinner, color: 'text-blue-300'}
                  : appearance[notification.kind];
                return (
                  <li key={notification.id} className="flex items-start gap-2 rounded-lg p-2 hover:bg-zinc-800">
                    <button
                      type="button"
                      disabled={!notification.route}
                      title={`${notification.title}: ${notification.body}`}
                      onClick={() => navigateToNotification(notification)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left disabled:cursor-default"
                    >
                      <FontAwesomeIcon icon={style.icon} className={`mt-0.5 shrink-0 ${style.color}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{notification.title}</span>
                        <span className="block line-clamp-2 wrap-break-word text-xs text-zinc-400">{notification.body}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissNotification(notification.id)}
                      aria-label={t('notificationDismiss')}
                      className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-700 hover:text-zinc-100"
                    >
                      <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>,
        document.body,
      )}
    </div>
  );
}
