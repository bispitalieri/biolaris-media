import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {SystemNotificationCenter} from '../components/SystemNotificationCenter';
import {APP_JOB_PROGRESS_EVENT, APP_NOTIFICATION_EVENT, type AppNotification} from '../lib/notifications';
import i18n from '../lib/i18n';

function emitNotification(kind: AppNotification['kind'], id: number, body = `${kind} message`) {
  window.dispatchEvent(new CustomEvent<AppNotification>(APP_NOTIFICATION_EVENT, {
    detail: {id, kind, title: `${kind} title`, body},
  }));
}

describe('system notification center', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps error notifications until dismissed', () => {
    vi.useFakeTimers();
    render(<SystemNotificationCenter />);
    act(() => emitNotification('error', 1));

    expect(screen.getByRole('alert')).toHaveTextContent('error message');
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: i18n.t('notificationDismiss')}));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('pauses the ten-second success timer while hovered', () => {
    vi.useFakeTimers();
    render(<SystemNotificationCenter />);
    act(() => emitNotification('success', 2));
    const notification = screen.getByRole('status');

    expect(notification.querySelector('p.mt-1')).toHaveClass('line-clamp-2');
    fireEvent.mouseEnter(notification);
    act(() => vi.advanceTimersByTime(15_000));
    expect(notification).toBeInTheDocument();
    fireEvent.mouseLeave(notification);
    act(() => vi.advanceTimersByTime(9_999));
    expect(notification).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the full error in the native title and emits a navigation request when clicked', () => {
    const fullError = 'First line\nSecond line\nThird line\nFourth line with the full details';
    render(<SystemNotificationCenter />);
    act(() => window.dispatchEvent(new CustomEvent<AppNotification>(APP_NOTIFICATION_EVENT, {
      detail: {id: 3, kind: 'error', title: 'Error', body: fullError, route: '/convert', sourcePath: '/long/queue/file.mp4'},
    })));
    const errorButton = screen.getByRole('button', {name: i18n.t('notificationGoToError')});
    expect(errorButton).toHaveAttribute('title', fullError);
    expect(errorButton).toHaveClass('line-clamp-2');

    const navigateListener = vi.fn();
    window.addEventListener('biolaris:notification-navigate', navigateListener);
    fireEvent.click(errorButton);
    expect(navigateListener).toHaveBeenCalledOnce();
    expect(navigateListener.mock.calls[0]?.[0]).toMatchObject({
      detail: {route: '/convert', sourcePath: '/long/queue/file.mp4'},
    });
    window.removeEventListener('biolaris:notification-navigate', navigateListener);
  });

  it('shows a spinner and local time for running jobs until they finish', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 11, 47));
    render(<SystemNotificationCenter />);
    act(() => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id: 'job-1', status: 'running', progress: 10, outputPath: null, error: null},
      }));
    });

    expect(screen.getByRole('status')).toHaveTextContent('10%');
    expect(screen.getByRole('status').querySelector('.animate-spin')).toBeInTheDocument();
    const expectedTime = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'en', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(Date.now());
    expect(screen.getByRole('status')).toHaveTextContent(expectedTime);
    act(() => vi.advanceTimersByTime(2_000));
    expect(screen.getByRole('status')).toHaveTextContent(expectedTime);

    act(() => {
      window.dispatchEvent(new CustomEvent(APP_JOB_PROGRESS_EVENT, {
        detail: {id: 'job-1', status: 'completed', progress: 100, outputPath: '/output', error: null},
      }));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
