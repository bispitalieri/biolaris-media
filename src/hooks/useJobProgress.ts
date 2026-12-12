import {useCallback, useEffect, useRef} from 'react';
import {subscribeToProgress, type JobUpdate} from '@/lib/media';

type JobUpdateHandler = (update: JobUpdate) => void;

export function useJobProgress() {
  const handlers = useRef(new Map<string, JobUpdateHandler>());
  const pendingUpdates = useRef(new Map<string, JobUpdate>());

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    void subscribeToProgress((update) => {
      const handler = handlers.current.get(update.id);
      if (handler) handler(update);
      else pendingUpdates.current.set(update.id, update);
    }).then((stopListening) => {
      if (active) unlisten = stopListening;
      else stopListening();
    }).catch(() => {
      // Progress remains available through the completed job state if subscription fails.
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const registerJob = useCallback((id: string, handler: JobUpdateHandler) => {
    handlers.current.set(id, handler);
    const earlyUpdate = pendingUpdates.current.get(id);
    if (!earlyUpdate) return false;
    pendingUpdates.current.delete(id);
    handler(earlyUpdate);
    return true;
  }, []);

  const clearJobs = useCallback(() => {
    handlers.current.clear();
  }, []);

  return {registerJob, clearJobs};
}