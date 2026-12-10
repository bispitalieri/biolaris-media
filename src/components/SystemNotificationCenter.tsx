import {useEffect, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faCheck, faCircleExclamation, faInfoCircle, faSpinner, faTriangleExclamation, faXmark} from '@fortawesome/free-solid-svg-icons';
import {useTranslation} from 'react-i18next';
import {APP_JOB_PROGRESS_EVENT, APP_NOTIFICATION_EVENT, APP_NOTIFICATION_NAVIGATE_EVENT, clearJobNotificationTarget, createAppNotificationId, type AppNotification} from '@/lib/notifications';
import type {JobUpdate} from '@/lib/media';

const appearance = {
  success: {icon: faCheck, color: 'text-emerald-300', border: 'border-emerald-700/60'},
  error: {icon: faCircleExclamation, color: 'text-red-300', border: 'border-red-700/60'},
  warning: {icon: faTriangleExclamation, color: 'text-amber-300', border: 'border-amber-700/60'},
  info: {icon: faInfoCircle, color: 'text-blue-300', border: 'border-blue-700/60'},
} as const;
const SUCCESS_NOTIFICATION_DURATION = 3_000;

type SuccessTimer = {
  timeoutId: number | null;
  startedAt: number;
  remaining: number;
};

export function SystemNotificationCenter() {
  const {t, i18n} = useTranslation('common');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [now, setNow] = useState(Date.now());
  const successTimers = useRef(new Map<number, SuccessTimer>());

  useEffect(() => {
    const handleNotification = (event: Event) => {
      const {detail} = event as CustomEvent<AppNotification>;
      setNotifications((current) => [
        ...current.filter((notification) => notification.jobId !== detail.jobId || !detail.jobId),
        detail,
      ]);

      if (detail.kind === 'success') {
        const timeoutId = window.setTimeout(() => {
          successTimers.current.delete(detail.id);
          setNotifications((current) => current.filter((notification) => notification.id !== detail.id));
        }, SUCCESS_NOTIFICATION_DURATION);
        successTimers.current.set(detail.id, {
          timeoutId,
          startedAt: Date.now(),
          remaining: SUCCESS_NOTIFICATION_DURATION,
        });
      }
    };

    const handleJobProgress = (event: Event) => {
      const {detail: update} = event as CustomEvent<JobUpdate>;
      if (update.status === 'running') {
        setNotifications((current) => {
          const existing = current.find((notification) => notification.jobId === update.id);
          if (existing) {
            return current.map((notification) => notification.id === existing.id
              ? {...notification, progress: update.progress}
              : notification);
          }
          return [...current, {
            id: createAppNotificationId(),
            jobId: update.id,
            kind: 'pending',
            title: t('notificationPendingTitle'),
            body: t('notificationPendingBody'),
            progress: update.progress,
          }];
        });
      } else {
        setNotifications((current) => current.filter((notification) => notification.jobId !== update.id));
      }
    };

    window.addEventListener(APP_NOTIFICATION_EVENT, handleNotification);
    window.addEventListener(APP_JOB_PROGRESS_EVENT, handleJobProgress);
    return () => {
      window.removeEventListener(APP_NOTIFICATION_EVENT, handleNotification);
      window.removeEventListener(APP_JOB_PROGRESS_EVENT, handleJobProgress);
      successTimers.current.forEach(({timeoutId}) => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      });
      successTimers.current.clear();
    };
  }, [t]);

  const dismiss = (id: number) => {
    const timer = successTimers.current.get(id);
    if (timer?.timeoutId !== null && timer?.timeoutId !== undefined) {
      window.clearTimeout(timer.timeoutId);
    }
    successTimers.current.delete(id);
    const notification = notifications.find((item) => item.id === id);
    if (notification?.jobId) clearJobNotificationTarget(notification.jobId);
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  };

  const navigateToError = (notification: AppNotification) => {
    if (notification.route) {
      window.dispatchEvent(new CustomEvent(APP_NOTIFICATION_NAVIGATE_EVENT, {
        detail: {route: notification.route, sourcePath: notification.sourcePath},
      }));
    }
    // dismiss(notification.id);
  };

  const pauseSuccessTimer = (id: number) => {
    const timer = successTimers.current.get(id);
    if (!timer || timer?.timeoutId === null) return;
    window.clearTimeout(timer.timeoutId);
    timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt));
    timer.timeoutId = null;
  };

  const resumeSuccessTimer = (id: number) => {
    const timer = successTimers.current.get(id);
    if (!timer || timer?.timeoutId !== null) return;
    timer.startedAt = Date.now();
    timer.timeoutId = window.setTimeout(() => {
      successTimers.current.delete(id);
      setNotifications((current) => current.filter((notification) => notification.id !== id));
    }, timer.remaining);
  };

  useEffect(() => {
    if (!notifications.some((notification) => notification.kind === 'pending')) return;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [notifications]);

  return (
    <div className="pointer-events-none fixed right-2 bottom-20 z-50 flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-3">
      {notifications.map((notification) => {
        const isPending = notification.kind === 'pending';
        const style = notification.kind === 'pending'
          ? {icon: faSpinner, color: 'text-blue-300', border: 'border-blue-700/60'}
          : appearance[notification.kind];
        return (
          <div
            key={notification.id}
            role={notification.kind === 'error' ? 'alert' : 'status'}
            aria-live={notification.kind === 'error' ? 'assertive' : 'polite'}
            onMouseEnter={() => notification.kind === 'success' && pauseSuccessTimer(notification.id)}
            onMouseLeave={() => notification.kind === 'success' && resumeSuccessTimer(notification.id)}
            className={`pointer-events-auto relative flex items-start gap-3 rounded-xl border ${style.border} bg-zinc-900/95 p-4 text-zinc-100 shadow-xl backdrop-blur`}
          >
            <FontAwesomeIcon icon={style.icon} className={`mt-0.5 ${style.color} ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {isPending && (
                  <span className="mt-1 text-xs tabular-nums text-zinc-400">
                    {notification.progress !== undefined && `${notification.progress}% · `}
                  </span>
                )}
                {notification.title}
              </p>
              {notification.kind === 'error' ? (
                <button
                  type="button"
                  title={notification.body}
                  aria-label={t('notificationGoToError')}
                  onClick={() => navigateToError(notification)}
                  className="mt-1 block w-full line-clamp-2 wrap-break-word text-left text-sm text-zinc-300 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  <span className="line-clamp-2">{notification.body}</span>
                </button>
              ) : (
                <p className="mt-1 line-clamp-2 wrap-break-word text-sm text-zinc-300">{notification.body}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(notification.id)}
              aria-label={t('notificationDismiss')}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
