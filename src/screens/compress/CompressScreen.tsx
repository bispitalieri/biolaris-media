import {useCallback, useEffect, useState} from 'react';
import {DropZone} from '@/components/DropZone.tsx';
import {CompressionQueue, type CompressionQueueItem} from './components/CompressionQueue.tsx';
import {enqueueCompression, getParallelism, openOutputDirectory as openOutputDirectoryCommand, openOutputFile} from '@/lib/media.ts';
import {useTranslation} from 'react-i18next';
import {useAppSettings} from '@/lib/settings.tsx';
import {createNotificationBatch, registerJobNotificationTarget, skipNotificationBatchJob, type NotificationBatch} from '@/lib/notifications';
import {useQueueJobProgress} from '@/hooks/useQueueJobProgress';
import {getBasename, getFileExtensionWithDot, removeFileExtension} from '@/lib/fileUtils';

function outputForCompress(path: string) {
  return `${removeFileExtension(path)}-compressed${getFileExtensionWithDot(path)}`;
}

export function CompressScreen() {
  const {t} = useTranslation('compress');
  const {settings} = useAppSettings();
  const [compressItems, setCompressItems] = useState<CompressionQueueItem[]>([]);
  const [parallelism, setParallelism] = useState(1);
  const [openError, setOpenError] = useState<string | null>(null);
  const registerJob = useQueueJobProgress<CompressionQueueItem>(setCompressItems);

  useEffect(() => {
    getParallelism()
      .then(setParallelism)
      .catch(() => {
      });
  }, []);

  const addFilesCompress = useCallback((paths: string[]) => setCompressItems((previous) => {
    const existing = new Set(previous.map((item) => item.path));
    return [...previous, ...paths.filter((path) => !existing.has(path)).map((path) => ({
      path,
      name: getBasename(path),
      quality: 50 as const,
      status: 'ready' as const,
      progress: 0
    }))];
  }), []);

  const changeCompress = useCallback((path: string, patch: Partial<CompressionQueueItem>) => setCompressItems((all) => all.map((item) => item.path === path ? {...item, ...patch} : item)), []);

  const compress = useCallback(async (item: CompressionQueueItem, batch?: NotificationBatch) => {
    try {
      const outputPath = outputForCompress(item.path);
      const id = await enqueueCompression({
        inputPath: item.path,
        outputPath,
        quality: item.quality,
        preserveMetadata: true,
        autoRenameOutputs: settings.general.autoRenameOutputs
      });

      registerJobNotificationTarget(id, {
        route: '/compress',
        sourcePath: item.path,
        ...(batch && {batchId: batch.id, batchSize: batch.size}),
      });
      registerJob(id, item.path);
    } catch (error) {
      if (batch) skipNotificationBatchJob(batch);
      changeCompress(item.path, {status: 'failed', error: String(error)});
    }
  }, [changeCompress, registerJob, settings.general.autoRenameOutputs]);

  const compressMany = useCallback((batch: CompressionQueueItem[]) => {
    const notificationBatch = createNotificationBatch(batch.length);
    for (const item of batch) {
      void compress(item, notificationBatch);
    }
  }, [compress]);

  const openOutput = useCallback(async (path: string) => {
    setOpenError(null);
    try {
      await openOutputFile(path);
    } catch (error) {
      setOpenError(String(error));
    }
  }, []);

  const openOutputDirectory = useCallback(async (path: string) => {
    setOpenError(null);
    try {
      await openOutputDirectoryCommand(path);
    } catch (error) {
      setOpenError(String(error));
    }
  }, []);

  const removeItemCompress = useCallback((path: string) => {
    setCompressItems((all) => all.filter((item) => item.path !== path));
  }, []);

  const removeCompletedCompress = useCallback(() => {
    setCompressItems((all) => all.filter((item) => item.status !== 'completed'));
  }, []);

  const clearQueueCompress = useCallback(() => {
    setCompressItems([]);
  }, []);

  return (
    <>
      <header className="mb-8">
        <h1 className="text-xl font-bold tracking-tight">{t('compressTitle')}</h1>
        <p className="text-sm text-zinc-500">{t('description')} <span aria-hidden="true"> · </span>{t('concurrentProcesses', {count: parallelism})}</p>
      </header>
      <DropZone onFiles={addFilesCompress} multiple/>
      {openError && <p role="alert" className="mt-3 text-sm text-red-400">{t('openOutputError', {error: openError})}</p>}
      <CompressionQueue
        items={compressItems}
        onChange={changeCompress}
        onCompress={compress}
        onCompressMany={compressMany}
        onOpenOutput={(path) => void openOutput(path)}
        onOpenOutputDirectory={(path) => void openOutputDirectory(path)}
        onRemove={removeItemCompress}
        onRemoveCompleted={removeCompletedCompress}
        onClear={clearQueueCompress}
      />
    </>
  );
}
