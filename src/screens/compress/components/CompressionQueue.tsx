import {useEffect, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faArrowUpRightFromSquare, faBroom, faCompress, faFolderOpen, faListCheck, faSliders, faTrash} from '@fortawesome/free-solid-svg-icons';
import type {CompressionQuality} from '@/lib/media.ts';
import {AnchoredPopover} from '@/components/AnchoredPopover.tsx';
import {StickyActionBar} from '@/components/StickyActionBar.tsx';
import {useTranslation} from 'react-i18next';
import {TooltipText} from '@/components/TooltipText.tsx';

export type CompressionQueueItem = {
  path: string;
  name: string;
  quality: CompressionQuality;
  status: 'ready' | 'running' | 'completed' | 'failed';
  progress: number;
  outputPath?: string;
  error?: string
};

type Props = {
  items: CompressionQueueItem[];
  onChange: (path: string, patch: Partial<CompressionQueueItem>) => void;
  onCompress: (item: CompressionQueueItem) => void;
  onCompressMany: (items: CompressionQueueItem[]) => void;
  onOpenOutput: (path: string) => void;
  onOpenOutputDirectory: (path: string) => void;
  onRemove: (path: string) => void;
  onRemoveCompleted: () => void;
  onClear: () => void;
};

const qualityOptions: CompressionQuality[] = [30, 40, 50, 60, 70];

export function CompressionQueue({items, onChange, onCompress, onCompressMany, onOpenOutput, onOpenOutputDirectory, onRemove, onRemoveCompleted, onClear}: Readonly<Props>) {
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsTriggerRef = useRef<HTMLButtonElement>(null);
  const {t} = useTranslation('compress');
  const statusLabels: Record<CompressionQueueItem['status'], string> = {
    ready: t('statusReady'),
    running: t('statusRunning'),
    completed: t('statusCompleted'),
    failed: t('statusFailed'),
  };
  const hasCompleted = items.some((item) => item.status === 'completed');
  const selected = items.filter((item) => selectedPaths.includes(item.path));
  const readySelected = selected.filter((item) => item.status === 'ready' || item.status === 'failed');
  const selectedQuality = readySelected[0]?.quality ?? selected[0]?.quality ?? 50;
  const allSelected = items.length > 0 && items.every((item) => selectedPaths.includes(item.path));
  const selectionLabel = t(allSelected ? 'deselectAll' : 'selectAll');

  useEffect(() => {
    if (!readySelected.length) setOptionsOpen(false);
  }, [readySelected.length]);
  return <section className="mt-8">
    {items.length === 0 ?
      <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">{t('emptyQueue')}</div> :
      <div className="space-y-3">{items.map((item) => <article key={item.path} data-notification-path={item.path} tabIndex={-1} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">
        <div className="flex flex-wrap items-center gap-3">
          <input type="checkbox" aria-label={t('selectFile', {name: item.name})} checked={selectedPaths.includes(item.path)} onChange={() => setSelectedPaths((current) => current.includes(item.path) ? current.filter((path) => path !== item.path) : [...current, item.path])} className="accent-violet-500"/>
          <div className="min-w-0 flex-1"><TooltipText as="p" className="truncate font-medium">{item.name}</TooltipText><TooltipText as="p"
            className="truncate text-xs text-zinc-500">{item.path}</TooltipText></div>
          {selected.length === 0 && <label className="flex items-center gap-2 text-xs text-zinc-400">{t('quality')}
            <select aria-label={t('compressionQualityFor', {name: item.name})} value={item.quality} onChange={(e) => onChange(item.path, {quality: Number(e.target.value) as CompressionQuality})} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm">
              {qualityOptions.map((q) => <option key={q} value={q}>{q}%</option>)}
            </select>
          </label>}
          {selected.length === 0 && <button type="button" disabled={item.status === 'running' || item.status === 'completed'} onClick={() => onCompress(item)} aria-label={t('file')} title={t('file')} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium hover:bg-violet-500 text-white! disabled:cursor-not-allowed disabled:opacity-40">
            <FontAwesomeIcon icon={faCompress} aria-hidden="true"/>
            {t('file')}
          </button>
          }
          {item.status === 'completed' && item.outputPath && <>
            <button type="button" onClick={() => onOpenOutput(item.outputPath!)} aria-label={t('openOutputFile')} title={t('openOutputFile')} className="grid h-9 w-9 place-items-center rounded-lg border border-emerald-700 text-emerald-300 hover:bg-emerald-950/50">
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true"/>
            </button>
            <button type="button" onClick={() => onOpenOutputDirectory(item.outputPath!)} aria-label={t('openOutputDirectory')} title={t('openOutputDirectory')} className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800">
              <FontAwesomeIcon icon={faFolderOpen} aria-hidden="true"/>
            </button>
          </>}
          <button type="button" onClick={() => {
            setSelectedPaths((current) => current.filter((path) => path !== item.path));
            onRemove(item.path);
          }} disabled={item.status === 'running'} className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700 text-zinc-400 hover:border-red-500/50 hover:bg-red-950/40 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40" aria-label={t('removeFile', {name: item.name})} title={t('removeFile', {name: item.name})}>
            <FontAwesomeIcon icon={faTrash} aria-hidden="true"/>
          </button>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{width: `${item.progress}%`}}/>
          </div>
          <span className="w-24 text-right text-xs text-zinc-400">{statusLabels[item.status]} · {item.progress}%</span></div>
        {item.error && <p className="mt-2 text-xs text-red-400">{item.error}</p>}
      </article>)}</div>}
    <StickyActionBar className="mt-6 mb-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-zinc-400">{t('fileCount', {count: items.length})}</span>
          {items.length > 0 && <label title={selectionLabel} className="flex items-center gap-2 text-sm">
            <input type="checkbox" aria-label={selectionLabel} title={selectionLabel} checked={allSelected} onChange={() => setSelectedPaths(allSelected ? [] : items.map((item) => item.path))} className="accent-violet-500"/>
            <FontAwesomeIcon icon={faListCheck} title={selectionLabel} aria-hidden="true" className={allSelected ? 'text-[var(--accent-color)]' : 'text-zinc-400'}/>
          </label>}
        </div>
        {items.length > 0 && <div className="ml-auto flex flex-wrap items-center gap-2">
          {selected.length > 0 && <>
          <span className="text-sm text-zinc-300">{t('selectedCount', {count: selected.length})}</span>
          {readySelected.length > 0 && <>
            <button ref={optionsTriggerRef} type="button" aria-expanded={optionsOpen} aria-controls="compression-options"
              onClick={() => setOptionsOpen((open) => !open)}
              aria-label={t('settings')} title={t('settings')}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-300 transition hover:bg-zinc-800">
              <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>
              {t('settings')}
            </button>
            <button type="button" onClick={() => {
              setOptionsOpen(false);
              onCompressMany(readySelected);
            }} aria-label={t('selected', {count: readySelected.length})} title={t('selected', {count: readySelected.length})}
              className="inline-flex items-center gap-2 rounded-lg accent-fill px-4 py-2 text-sm font-medium transition hover:brightness-110">
              <FontAwesomeIcon icon={faCompress} aria-hidden="true"/>
              {t('selected', {count: readySelected.length})}
            </button>
          </>}
          </>}
          {hasCompleted && <div className="flex flex-wrap items-center justify-end gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {hasCompleted && <button type="button" onClick={() => {
                setSelectedPaths((current) => current.filter((path) => items.some((item) => item.path === path && item.status !== 'completed')));
                onRemoveCompleted();
              }} aria-label={t('removeCompleted')} title={t('removeCompleted')} className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700 text-zinc-300 transition hover:bg-zinc-800">
                <FontAwesomeIcon icon={faBroom} aria-hidden="true"/>
              </button>}
            </div>
          </div>}
          <button type="button" onClick={() => {
              setOptionsOpen(false);
              setSelectedPaths([]);
              onClear();
          }} aria-label={t('clearQueue')} title={t('clearQueue')} className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-red-500/50 bg-red-500/10 px-3 text-sm text-red-400 transition hover:bg-red-500/20 hover:text-red-300">
              <FontAwesomeIcon icon={faTrash} aria-hidden="true"/>
              {t('clearQueue')}
          </button>
        </div>}
      </div>
    </StickyActionBar>
    <AnchoredPopover open={optionsOpen && readySelected.length > 0} onClose={() => setOptionsOpen(false)} triggerRef={optionsTriggerRef}
      id="compression-options" labelledBy="compression-options-title">
      <h2 id="compression-options-title" className="mb-4 text-sm font-semibold">{t('settings')}</h2>
      <label className="flex flex-col gap-2 text-sm font-medium">
        <span>{t('quality')}</span>
        <select aria-label={t('qualityForSelected')} value={selectedQuality}
          onChange={(event) => readySelected.forEach((item) => onChange(item.path, {quality: Number(event.target.value) as CompressionQuality}))}
          className="accent-focus w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm">
          {qualityOptions.map((quality) => <option key={quality} value={quality}>{quality}%</option>)}
        </select>
      </label>
    </AnchoredPopover>
  </section>;
}
