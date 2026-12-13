import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {NotificationBell} from '../components/NotificationBell';
import {SystemNotificationCenterProvider} from '@/providers/SystemNotificationCenterProvider';
import {APP_JOB_PROGRESS_EVENT, APP_NOTIFICATION_EVENT, notifySystem, registerJobNotificationTarget, type AppNotification} from '../lib/notifications';
import i18n from '../lib/i18n';

function emitNotification(kind: AppNotification['kind'], id: number, body = `${kind} message`) {
  window.dispatchEvent(new CustomEvent<AppNotification>(APP_NOTIFICATION_EVENT, {
    detail: {id, kind, title: `${kind} title`, body},
  }));
}

function renderNotificationCenter(route = '/convert') {
  return render(
    <SystemNotificationCenterProvider route={route}><NotificationBell key={route} /></SystemNotificationCenterProvider>,
  );
}

describe('system notification center', () => {
  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.removeItem('biolaris-settings');
  });

  it('automatically dismisses error toasts after 1.5 seconds', () => {
    vi.useFakeTimers();
    renderNotificationCenter();
    act(() => emitNotification('error', 1));

    expect(screen.getByRole('alert')).toHaveTextContent('error message');
    act(() => vi.advanceTimersByTime(1_499));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: i18n.t('notification:notificationBell')}));
    expect(screen.getByText('error title')).toBeInTheDocument();
  });

  it('renders a single-line toast and dismisses it after 1.5 seconds', () => {
    vi.useFakeTimers();
    renderNotificationCenter();
    act(() => emitNotification('success', 2));
    const notification = screen.getByRole('status');

    expect(notification.querySelector('p')).toHaveClass('truncate');
    act(() => vi.advanceTimersByTime(1_499));
    expect(notification).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('includes the operation and source file name in job notifications', async () => {
    renderNotificationCenter();
    registerJobNotificationTarget('job-specific', {
      route: '/convert',
      sourcePath: '/queue/photos/photo.jpg',
    });

    await act(async () => {
      await notifySystem('success', undefined, 'job-specific');
    });

    const notification = screen.getByRole('status');
    expect(notification).toHaveTextContent('photo.jpg');
    expect(notification).toHaveTextContent(i18n.t('convert'));
  });

  it('keeps in-app notifications enabled when desktop notifications are disabled', async () => {
    window.localStorage.setItem('biolaris-settings', JSON.stringify({
      general: {desktopNotifications: false},
    }));
    renderNotificationCenter();

    await act(async () => {
      await notifySystem('error', 'Preview failed');
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Preview failed');
  });

  it('navigates to the source item from the notification inbox', () => {
    const fullError = 'First line\nSecond line\nThird line\nFourth line with the full details';
    renderNotificationCenter();
    act(() => window.dispatchEvent(new CustomEvent<AppNotification>(APP_NOTIFICATION_EVENT, {
      detail: {id: 3, kind: 'error', title: 'Error', body: fullError, route: '/convert', sourcePath: '/long/queue/file.mp4'},
    })));
    fireEvent.click(screen.getByRole('button', {name: i18n.t('notification:notificationBell')}));

    const navigateListener = vi.fn();
    window.addEventListener('biolaris:notification-navigate', navigateListener);
    fireEvent.click(screen.getByRole('button', {name: /Error[\s\S]*Fourth line with the full details/}));
    expect(navigateListener).toHaveBeenCalledOnce();
    expect(navigateListener.mock.calls[0]?.[0]).toMatchObject({
      detail: {route: '/convert', sourcePath: '/long/queue/file.mp4'},
    });
    window.removeEventListener('biolaris:notification-navigate', navigateListener);
  });

  it('keeps the inbox above scrolling content and closes it on outside pointer input', () => {
    renderNotificationCenter();
    const bell = screen.getByRole('button', {name: i18n.t('notification:notificationBell')});
    fireEvent.click(bell);

    const inbox = screen.getByRole('region', {name: i18n.t('notification:notificationInboxTitle')});
    expect(inbox.parentElement).toBe(document.body);
    expect(inbox).toHaveClass('fixed', 'z-[9999]');

    fireEvent.pointerDown(inbox);
    expect(bell).toHaveAttribute('aria-expanded', 'true');
    fireEvent.pointerDown(document.body);
    expect(bell).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows a spinner and local time for running jobs until they finish', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 11, 47));
    renderNotificationCenter();
    act(() => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id: 'job-1', status: 'running', progress: 10, outputPath: null, error: null},
      }));
    });

    expect(screen.getByRole('status')).toHaveTextContent('10%');
    expect(screen.getByRole('status').querySelector('.animate-spin')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id: 'job-1', status: 'completed', progress: 100, outputPath: '/output', error: null},
      }));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows one two-line pending toast with the weighted progress of a batch', () => {
    renderNotificationCenter();
    const batchId = 'multi-file-batch';
    for (const id of ['job-a', 'job-b', 'job-c']) {
      registerJobNotificationTarget(id, {route: '/convert', batchId, batchSize: 3});
    }

    const emitProgress = (id: string, status: 'running' | 'completed' | 'failed', progress: number) => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id, status, progress, outputPath: null, error: null},
      }));
    };

    act(() => {
      emitProgress('job-a', 'running', 40);
      emitProgress('job-b', 'running', 80);
    });

    let pending = screen.getByRole('status');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(pending).toHaveTextContent('40%');
    expect(pending.querySelectorAll('p')).toHaveLength(2);

    act(() => {
      emitProgress('job-a', 'completed', 100);
      emitProgress('job-c', 'running', 60);
    });
    pending = screen.getByRole('status');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(pending).toHaveTextContent('80%');
    expect(pending).toHaveTextContent('1/3');

    act(() => {
      emitProgress('job-b', 'completed', 100);
      emitProgress('job-c', 'failed', 0);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('stacks notifications top to bottom with the newest toast at the bottom', () => {
    const {container} = renderNotificationCenter();
    registerJobNotificationTarget('job-bottom', {
      route: '/convert',
      batchId: 'bottom-anchored-batch',
      batchSize: 2,
    });
    act(() => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id: 'job-bottom', status: 'running', progress: 35, outputPath: null, error: null},
      }));
      emitNotification('success', 31, 'completed');
    });

    const stack = container.querySelector('.pointer-events-none.fixed');
    const pendingToast = screen.getByRole('status', {name: /Overall progress/});
    const successToast = screen.getByRole('status', {name: /success title/});
    expect(stack).toHaveClass('top-12');
    expect(stack).not.toHaveClass('bottom-20');
    expect(stack?.firstElementChild).toBe(pendingToast);
    expect(stack?.lastElementChild).toBe(successToast);
  });

  it('clears toast and inbox notifications when the route changes', () => {
    const {rerender} = renderNotificationCenter();
    act(() => emitNotification('error', 4));
    fireEvent.click(screen.getByRole('button', {name: i18n.t('notification:notificationBell')}));
    expect(screen.getAllByText('error title')).toHaveLength(2);

    rerender(
      <SystemNotificationCenterProvider route="/compress"><NotificationBell /></SystemNotificationCenterProvider>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('error title')).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: i18n.t('notification:notificationBell')})).toHaveAttribute('aria-expanded', 'false');
  });
});
