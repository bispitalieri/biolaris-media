import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faBell, faSpinner, faXmark} from '@fortawesome/free-solid-svg-icons';
import {createPortal} from 'react-dom';
import {useTranslation} from 'react-i18next';
import {APP_NOTIFICATION_NAVIGATE_EVENT, type AppNotification, type NotificationTarget} from '@/lib/notifications';
import {notificationAppearance, useNotifications} from '@/providers/SystemNotificationCenterProvider';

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
                  : notificationAppearance[notification.kind];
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