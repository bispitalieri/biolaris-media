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
export const APP_NOTIFICATION_TARGET_EVENT = 'biolaris:notification-target';
export const APP_NOTIFICATION_BATCH_SIZE_EVENT = 'biolaris:notification-batch-size';
export const APP_NOTIFICATION_NAVIGATE_EVENT = 'biolaris:notification-navigate';
let nextNotificationId = 0;
export const createAppNotificationId = () => ++nextNotificationId;
let nextNotificationBatchId = 0;

export type NotificationTarget = {
  route: string;
  sourcePath?: string;
  batchId?: string;
  batchSize?: number;
};

export type NotificationBatch = {
  id: string;
  size: number;
};

export function createNotificationBatch(size: number): NotificationBatch {
  return {id: `notification-batch-${++nextNotificationBatchId}`, size};
}

export function skipNotificationBatchJob(batch: NotificationBatch) {
  batch.size = Math.max(0, batch.size - 1);
  window.dispatchEvent(new CustomEvent(APP_NOTIFICATION_BATCH_SIZE_EVENT, {
    detail: {batchId: batch.id, size: batch.size},
  }));
}

const jobNotificationTargets = new Map<string, NotificationTarget>();

export function registerJobNotificationTarget(jobId: string, target: NotificationTarget) {
  const previous = jobNotificationTargets.get(jobId);
  const updated = {...previous, ...target};
  jobNotificationTargets.set(jobId, updated);
  if (previous?.batchId !== updated.batchId || previous?.batchSize !== updated.batchSize) {
    window.dispatchEvent(new CustomEvent(APP_NOTIFICATION_TARGET_EVENT, {
      detail: {jobId, target: updated},
    }));
  }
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

const operationKeys: Record<string, string> = {
  '/convert': 'convert',
  '/compress': 'compress',
  '/crop': 'crop',
  '/combine-videos': 'combineVideos',
  '/slideshow': 'slideshow',
  '/app-icon': 'appIcon',
  '/remove-background': 'removeBackground',
  '/vectorize': 'vectorize',
  '/download-video': 'downloadVideo',
  '/merge-audio': 'mergeAudio',
  '/split-by-chapter': 'splitByChapter',
  '/combine-pdfs': 'combinePdfs',
  '/images-to-pdf': 'imagesToPdf',
  '/split-pdfs': 'splitPdfs',
  '/organize-pages': 'organizePages',
};

function basename(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

function getJobDetails(jobId: string | undefined) {
  if (!jobId) return undefined;
  const target = getJobNotificationTarget(jobId);
  if (!target) return undefined;
  const fileName = target.sourcePath ? basename(target.sourcePath) : undefined;
  const operationKey = operationKeys[target.route];
  return {target, fileName, operationKey};
}

export async function notifySystem(
  kind: SystemNotificationKind,
  body?: string,
  jobId?: string,
): Promise<void> {
  if (!loadAppSettings().general.desktopNotifications) return;

  const {default: i18n} = await import('./i18n');
  const details = getJobDetails(jobId);
  const operation = details?.operationKey
    ? String(i18n.t(details.operationKey as never))
    : undefined;
  const fileName = details?.fileName;
  const hasJobDetails = Boolean(operation || fileName);
  const title = String(hasJobDetails
    ? operation && fileName
      ? i18n.t('notificationJobTitle', {ns: 'notification', operation, fileName})
      : operation || fileName || i18n.t(titleKeys[kind], {ns: 'notification'})
    : i18n.t(titleKeys[kind], {ns: 'notification'}));
  const message = body || String(kind === 'success' && operation && fileName
    ? i18n.t('notificationJobSuccessBody', {ns: 'notification', operation, fileName})
    : kind === 'error' && operation && fileName
      ? i18n.t('notificationJobErrorBody', {ns: 'notification', operation, fileName})
      : i18n.t(kind === 'success'
        ? 'notificationSuccessBody'
        : kind === 'error'
          ? 'notificationErrorBody'
          : kind === 'warning'
            ? 'notificationWarningBody'
            : kind === 'info'
              ? 'notificationInfoBody'
              : 'notificationPendingBody', {ns: 'notification'}));
  const target = details?.target;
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
