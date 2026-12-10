import {isTauri} from '@tauri-apps/api/core';
import {isPermissionGranted, requestPermission, sendNotification} from '@tauri-apps/plugin-notification';
import {loadAppSettings} from './settings';

export type SystemNotificationKind = 'success' | 'error' | 'warning' | 'info' | 'pending';

export type AppNotification = {
  id: number;
  kind: SystemNotificationKind;
  title: string;
  body: string;
  jobId?: string;
  progress?: number;
  route?: string;
  sourcePath?: string;
};

export const APP_NOTIFICATION_EVENT = 'biolaris:notification';
export const APP_JOB_PROGRESS_EVENT = 'biolaris:job-progress';
export const APP_NOTIFICATION_NAVIGATE_EVENT = 'biolaris:notification-navigate';
let nextNotificationId = 0;
export const createAppNotificationId = () => ++nextNotificationId;

export type NotificationTarget = {
  route: string;
  sourcePath?: string;
};

const jobNotificationTargets = new Map<string, NotificationTarget>();

export function registerJobNotificationTarget(jobId: string, target: NotificationTarget) {
  jobNotificationTargets.set(jobId, {...jobNotificationTargets.get(jobId), ...target});
}

export function getJobNotificationTarget(jobId: string) {
  return jobNotificationTargets.get(jobId);
}

export function clearJobNotificationTarget(jobId: string) {
  jobNotificationTargets.delete(jobId);
}

const titleKeys = {
  success: 'notificationSuccessTitle',
  error: 'notificationErrorTitle',
  warning: 'notificationWarningTitle',
  info: 'notificationInfoTitle',
  pending: 'notificationPendingTitle',
} as const satisfies Record<SystemNotificationKind, string>;

export async function notifySystem(
  kind: SystemNotificationKind,
  body?: string,
  jobId?: string,
): Promise<void> {
  if (!loadAppSettings().general.desktopNotifications) return;

  const {default: i18n} = await import('./i18n');
  const title = i18n.t(titleKeys[kind]);
  const message = body || i18n.t(kind === 'success'
    ? 'notificationSuccessBody'
    : kind === 'error'
      ? 'notificationErrorBody'
      : kind === 'warning'
        ? 'notificationWarningBody'
        : kind === 'info'
          ? 'notificationInfoBody'
          : 'notificationPendingBody');
  const target = jobId ? getJobNotificationTarget(jobId) : undefined;
  window.dispatchEvent(new CustomEvent<AppNotification>(APP_NOTIFICATION_EVENT, {
    detail: {
      id: createAppNotificationId(),
      kind,
      title,
      body: message,
      jobId,
      route: target?.route ?? window.location.pathname,
      sourcePath: target?.sourcePath,
    },
  }));

  if (jobId && kind !== 'error') clearJobNotificationTarget(jobId);

  if (!isTauri() || kind === 'pending') return;

  try {
    let permissionGranted = await isPermissionGranted();
    if (!permissionGranted) {
      permissionGranted = (await requestPermission()) === 'granted';
    }
    if (!permissionGranted) return;

    sendNotification({
      title,
      body: message,
    });
  } catch {
    // Notification delivery is optional and must never disrupt media operations.
  }
}
