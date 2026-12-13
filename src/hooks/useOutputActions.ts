import {useCallback, useState} from 'react';
import {openOutputDirectory as openOutputDirectoryCommand, openOutputFile} from '@/lib/media';

export function useOutputActions() {
  const [openError, setOpenError] = useState<string | null>(null);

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

  return {openError, openOutput, openOutputDirectory};
}
