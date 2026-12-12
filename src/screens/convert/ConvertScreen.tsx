import {useCallback, useEffect, useState} from 'react';
import {DropZone} from '@/components/DropZone';
import {ConversionQueue, type QueueItem} from '@/screens/convert/components/ConversionQueue';
import {enqueueConversion, getParallelism, openOutputDirectory as openOutputDirectoryCommand, openOutputFile, type OutputFormat, detectFileType} from '@/lib/media';
import {getConfiguredFormat, getConfiguredQuality, useAppSettings} from '@/lib/settings';
import {createNotificationBatch, registerJobNotificationTarget, skipNotificationBatchJob, type NotificationBatch} from '@/lib/notifications';
import {useTranslation} from 'react-i18next';
import {useQueueJobProgress} from '@/hooks/useQueueJobProgress';
import {getBasename, removeFileExtension} from '@/lib/fileUtils';

function outputForConvert(path: string, format: OutputFormat) {
  return `${removeFileExtension(path)}-converted.${format}`;
}

export function ConvertScreen() {
  const {t} = useTranslation('convert');
  const {settings} = useAppSettings();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [parallelism, setParallelism] = useState(1);
  const [openError, setOpenError] = useState<string | null>(null);
  const registerJob = useQueueJobProgress<QueueItem>(setItems);

  useEffect(() => {
    getParallelism()
      .then(setParallelism)
      .catch(() => {
      });
  }, []);

  const addFilesConvert = useCallback((paths: string[]) => setItems((previous) => {
    const existing = new Set(previous.map((item) => item.path));
    return [...previous, ...paths.filter((path) => !existing.has(path)).map((path) => {
      const fileType = detectFileType(path);
      const format = getConfiguredFormat(fileType);
      return {
        path,
        name: getBasename(path),
        format,
        quality: getConfiguredQuality(fileType, format),
        status: 'ready' as const,
        progress: 0
      };
    })];
  }), []);

  const changeConvert = useCallback((path: string, patch: Partial<QueueItem>) => setItems((all) => all.map((item) => item.path === path ? {...item, ...patch} : item)), []);

  const convert = useCallback(async (item: QueueItem, batch?: NotificationBatch) => {
    try {
      const outputPath = outputForConvert(item.path, item.format);
      const id = await enqueueConversion({
        inputPath: item.path,
        outputPath,
        format: item.format,
        quality: item.quality,
        preserveMetadata: true,
        autoRenameOutputs: settings.general.autoRenameOutputs
      });

      registerJobNotificationTarget(id, {
        route: '/convert',
        sourcePath: item.path,
        ...(batch && {batchId: batch.id, batchSize: batch.size}),
      });
      registerJob(id, item.path);
    } catch (error) {
      if (batch) skipNotificationBatchJob(batch);
      changeConvert(item.path, {status: 'failed', error: String(error)});
    }
  }, [changeConvert, registerJob, settings.general.autoRenameOutputs]);

  const convertMany = useCallback((batch: QueueItem[]) => {
    const notificationBatch = createNotificationBatch(batch.length);
    for (const item of batch) {
      void convert(item, notificationBatch);
    }
  }, [convert]);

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

  const removeItemConvert = useCallback((path: string) => {
    setItems((all) => all.filter((item) => item.path !== path));
  }, []);

  const removeCompletedConvert = useCallback(() => {
    setItems((all) => all.filter((item) => item.status !== 'completed'));
  }, []);

  const clearQueueConvert = useCallback(() => {
    setItems([]);
  }, []);

  return (
    <>
      <header className="mb-8">
        <h1 className="text-xl font-bold tracking-tight">{t('convertTitle')}</h1>
        <p className="text-sm text-zinc-500">{t('description')} <span aria-hidden="true"> · </span>{t('concurrentProcesses', {count: parallelism})}</p>
      </header>
      <DropZone onFiles={addFilesConvert} multiple/>
      {openError && <p role="alert" className="mt-3 text-sm text-red-400">{t('openOutputError', {error: openError})}</p>}
      <ConversionQueue
        items={items}
        onChange={changeConvert}
        onConvert={convert}
        onConvertMany={convertMany}
        onOpenOutput={(path) => void openOutput(path)}
        onOpenOutputDirectory={(path) => void openOutputDirectory(path)}
        onRemove={removeItemConvert}
        onRemoveCompleted={removeCompletedConvert}
        onClear={clearQueueConvert}
      />
    </>
  );
}
