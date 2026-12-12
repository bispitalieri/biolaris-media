import {useCallback, useState} from 'react';

type SelectableQueueItem = {path: string; status: string};

export function useQueueSelection<T extends SelectableQueueItem>(items: T[]) {
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const selected = items.filter((item) => selectedPaths.includes(item.path));
  const readySelected = selected.filter((item) => item.status === 'ready' || item.status === 'failed');
  const allSelected = items.length > 0 && items.every((item) => selectedPaths.includes(item.path));

  const togglePath = useCallback((path: string) => {
    setSelectedPaths((current) => current.includes(path)
      ? current.filter((selectedPath) => selectedPath !== path)
      : [...current, path]);
  }, []);
  const toggleAll = useCallback(() => {
    setSelectedPaths(allSelected ? [] : items.map((item) => item.path));
  }, [allSelected, items]);

  return {selectedPaths, setSelectedPaths, selected, readySelected, allSelected, togglePath, toggleAll};
}