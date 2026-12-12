import {useCallback, type Dispatch, type SetStateAction} from 'react';
import type {JobUpdate} from '@/lib/media';
import {useJobProgress} from '@/hooks/useJobProgress';

type ProgressQueueItem = {
  path: string;
  status: 'ready' | JobUpdate['status'];
  progress: number;
  outputPath?: string;
  error?: string;
};

export function useQueueJobProgress<T extends ProgressQueueItem>(setItems: Dispatch<SetStateAction<T[]>>) {
  const {registerJob: registerProgressHandler} = useJobProgress();

  const applyUpdate = useCallback((path: string, update: JobUpdate) => {
    setItems((items) => items.map((item) => item.path === path ? {
      ...item,
      status: update.status,
      progress: update.progress,
      outputPath: update.outputPath ?? item.outputPath,
      error: update.error ?? undefined,
    } : item));
  }, [setItems]);

  return useCallback((id: string, path: string, initialProgress = 0) => {
    const hasEarlyUpdate = registerProgressHandler(id, (update) => applyUpdate(path, update));
    if (!hasEarlyUpdate) {
      applyUpdate(path, {
        id,
        status: 'running',
        progress: initialProgress,
        outputPath: null,
        error: null,
      });
    }
  }, [applyUpdate, registerProgressHandler]);
}