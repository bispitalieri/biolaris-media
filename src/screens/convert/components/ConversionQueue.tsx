import {useEffect, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import {faArrowUpRightFromSquare, faBroom, faFile, faFilePdf, faFolderOpen, faImage, faListCheck, faMusic, faPlay, faSliders, faTrash, faVideo} from '@fortawesome/free-solid-svg-icons';
import {detectFileType} from '@/lib/media';
import type {OutputFormat, FileType} from '@/lib/media';
import {useTranslation} from 'react-i18next';
import {getConfiguredQuality} from '@/lib/settings';
import {AnchoredPopover} from '@/components/AnchoredPopover';
import {StickyActionBar} from '@/components/StickyActionBar';
import {TooltipText} from '@/components/TooltipText';

const selectionTypeIcons: Record<string, IconDefinition> = {
  image: faImage,
  video: faVideo,
  audio: faMusic,
  pdf: faFilePdf,
};

export type QueueItem = {
  path: string;
  name: string;
  format: OutputFormat;
  quality: number;
  status: 'ready' | 'running' | 'completed' | 'failed';
  progress: number;
  outputPath?: string;
  error?: string
};
type Props = {
  items: QueueItem[];
  onChange: (path: string, patch: Partial<QueueItem>) => void;
  onConvert: (item: QueueItem) => void;
  onConvertMany: (items: QueueItem[]) => void;
  onOpenOutput: (path: string) => void;
  onOpenOutputDirectory: (path: string) => void;
  onRemove: (path: string) => void;
  onRemoveCompleted: () => void;
  onClear: () => void;
};
function getAvailableFormats(fileType: FileType): OutputFormat[] {
  switch (fileType) {
    case 'image':
    case 'raw':
      return ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif', 'jxl', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'tga', 'dds', 'hdr', 'exr', 'pcx', 'pbm', 'pgm', 'ppm', 'pnm'];
    case 'audio':
      return ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus'];
    case 'video':
      return ['mp4', 'webm', 'mkv', 'avi', 'mov', 'gif'];
    case 'pdf':
      return ['jpg', 'png', 'webp'];
    default:
      return ['jpg', 'png', 'webp'];
  }
}

export function ConversionQueue({items, onChange, onConvert, onConvertMany, onOpenOutput, onOpenOutputDirectory, onRemove, onRemoveCompleted, onClear}: Readonly<Props>) {
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsTriggerRef = useRef<HTMLButtonElement>(null);
  const {t} = useTranslation('convert');
  const statusLabels: Record<QueueItem['status'], string> = {
    ready: t('statusReady'),
    running: t('statusRunning'),
    completed: t('statusCompleted'),
    failed: t('statusFailed'),
  };
  const hasCompleted = items.some((item) => item.status === 'completed');
  const groups = new Map<string, QueueItem[]>();
  for (const item of items) {
    const detected = detectFileType(item.path);
    const typeKey = detected === 'raw' ? 'image' : detected;
    groups.set(typeKey, [...(groups.get(typeKey) ?? []), item]);
  }
  const selected = items.filter((item) => selectedPaths.includes(item.path));
  const readySelected = selected.filter((item) => item.status === 'ready' || item.status === 'failed');
  const allSelected = items.length > 0 && selected.length === items.length;
  const selectedFormats = selected.length ? getAvailableFormats(detectFileType(selected[0].path)).filter((format) => selected.every((item) => getAvailableFormats(detectFileType(item.path)).includes(format))) : [];
  const selectedFormat = selectedFormats.includes(selected[0]?.format) ? selected[0].format : selectedFormats[0];
  const selectedQuality = selected[0]?.quality ?? 23;

  useEffect(() => {
    if (!readySelected.length) setOptionsOpen(false);
  }, [readySelected.length]);
  
  return <section className="mt-8">
    {items.length === 0 ? (
      <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">{t('emptyQueue')}</div>
    ) : (
      <div className="space-y-3">{items.map((item) => {
        const availableFormats = getAvailableFormats(detectFileType(item.path));
        const isVideo = detectFileType(item.path) === 'video';

        return (
          <article key={item.path} data-notification-path={item.path} tabIndex={-1} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400">
            <div className="flex flex-wrap items-center gap-3">
              <input type="checkbox" aria-label={t('selectFile', {name: item.name})} checked={selectedPaths.includes(item.path)} onChange={() => setSelectedPaths((current) => current.includes(item.path) ? current.filter((path) => path !== item.path) : [...current, item.path])} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  {isVideo && <span title={t('videos')} className="shrink-0 text-zinc-400" style={{color: selectedPaths.includes(item.path) ? 'var(--accent-color)' : undefined}}><FontAwesomeIcon icon={faVideo} aria-hidden="true"/></span>}
                  <TooltipText as="p" className="truncate font-medium">{item.name}</TooltipText>
                </div>
                <TooltipText as="p" className="truncate text-xs text-zinc-500">{item.path}</TooltipText>
              </div>
              {selected.length === 0 && item.status !== 'completed' && <select aria-label={t('outputFormatFor', {name: item.name})} value={item.format} disabled={item.status === 'running'} onChange={(e) => {
                const format = e.target.value as OutputFormat;
                onChange(item.path, {format, quality: getConfiguredQuality(detectFileType(item.path), format)});
              }} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm">{availableFormats.map((f) =>
                <option key={f} value={f}>{f.toUpperCase()}</option>
              )}</select>}
              {selected.length === 0 && item.status !== 'completed' && <label className="flex items-center gap-2 text-xs text-zinc-400">{t('quality')} {item.quality}<input
                aria-label={t('qualityFor', {name: item.name})} type="range" min="0" max="100" value={item.quality}
                disabled={item.status === 'running'}
                onChange={(e) => onChange(item.path, {quality: Number(e.target.value)})}
                className="w-24 accent-violet-500 disabled:cursor-not-allowed disabled:opacity-40"/></label>}
              {selected.length === 0 && item.status !== 'completed' && <button type="button" disabled={item.status === 'running'} onClick={() => onConvert(item)} aria-label={t('convertFile')} title={t('convertFile')} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium hover:bg-violet-500 text-white! disabled:cursor-not-allowed disabled:opacity-40">
                <FontAwesomeIcon icon={faPlay} aria-hidden="true"/>
                {t('convertFile')}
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
              <span className="w-24 text-right text-xs text-zinc-400">{statusLabels[item.status]} · {item.progress}%</span>
            </div>
            {item.error && <p className="mt-2 text-xs text-red-400">{item.error}</p>}
          </article>
        );
      })}
      </div>
    )}
    <StickyActionBar className="mt-6 mb-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-sm text-zinc-400">{t('fileCount', {count: items.length})}</span>
          {items.length > 0 && <>
            <button type="button"
              aria-label={t(allSelected ? 'deselectAll' : 'selectAll')}
              title={t(allSelected ? 'deselectAll' : 'selectAll')}
              name={t(allSelected ? 'deselectAll' : 'selectAll')}
              aria-pressed={allSelected}
              onClick={() => setSelectedPaths(allSelected ? [] : items.map((item) => item.path))}
              className="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-800"
              style={{color: allSelected ? 'var(--accent-color)' : undefined}}>
              <FontAwesomeIcon icon={faListCheck} aria-hidden="true"/>
            </button>
            {[...groups].map(([typeKey, group]) => {
              const paths = group.map((item) => item.path);
              const allSelected = paths.every((path) => selectedPaths.includes(path));
              const someSelected = paths.some((path) => selectedPaths.includes(path));
              const typeNames: Record<string, string> = {image: t('images'), video: t('videos'), audio: t('audio'), pdf: t('pdf')};
              return <label key={typeKey} title={typeNames[typeKey] ?? typeKey} className="grid h-8 w-8 place-items-center rounded-lg text-sm text-zinc-400 transition hover:bg-zinc-800" style={{color: someSelected ? 'var(--accent-color)' : undefined}}>
                <input type="checkbox" aria-label={typeNames[typeKey] ?? typeKey} checked={allSelected} onChange={() => setSelectedPaths((current) => allSelected ? current.filter((path) => !paths.includes(path)) : [...new Set([...current, ...paths])])} className="sr-only peer"/>
                <FontAwesomeIcon icon={selectionTypeIcons[typeKey] ?? faFile} aria-hidden="true" className="peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet-400"/>
              </label>;
            })}
          </>}
        </div>
        {items.length > 0 && <div className="ml-auto flex flex-wrap items-center gap-2">
          {selected.length > 0 && <>
          <span className="text-sm text-zinc-300">{t('selectedCount', {count: selected.length})}</span>
          {readySelected.length > 0 && <button ref={optionsTriggerRef} type="button" aria-expanded={optionsOpen} aria-controls="conversion-options"
            onClick={() => setOptionsOpen((open) => !open)}
            aria-label={t('settings')} title={t('settings')}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-300 transition hover:bg-zinc-800">
            <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>
            {t('settings')}
          </button>}
          {readySelected.length > 0 && <button type="button" onClick={() => {
            setOptionsOpen(false);
            onConvertMany(readySelected);
          }} aria-label={t('convertSelected', {count: readySelected.length})} title={t('convertSelected', {count: readySelected.length})}
            className="inline-flex items-center gap-2 rounded-lg accent-fill px-4 py-2 text-sm font-medium transition hover:brightness-110">
            <FontAwesomeIcon icon={faPlay} aria-hidden="true"/>
            {t('convertSelected', {count: readySelected.length})}
          </button>}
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
          </button>
        </div>}
      </div>
    </StickyActionBar>
    <AnchoredPopover open={optionsOpen && readySelected.length > 0} onClose={() => setOptionsOpen(false)} triggerRef={optionsTriggerRef}
      id="conversion-options" labelledBy="conversion-options-title">
      <h2 id="conversion-options-title" className="mb-4 text-sm font-semibold">{t('settings')}</h2>
      <div className="space-y-4">
        <label className="flex flex-col gap-2 text-sm font-medium">
          <span>{t('outputFormatForSelected')}</span>
          <select aria-label={t('outputFormatForSelected')} value={selectedFormat ?? ''} disabled={!selectedFormats.length} onChange={(event) => readySelected.forEach((item) => {
            const format = event.target.value as OutputFormat;
            onChange(item.path, {format, quality: getConfiguredQuality(detectFileType(item.path), format)});
          })} className="accent-focus w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm">
            {selectedFormats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
          </select>
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{t('quality')} {selectedQuality}</span>
          <input aria-label={t('qualityForSelected')} type="range" min="0" max="100" value={selectedQuality}
            onChange={(event) => readySelected.forEach((item) => onChange(item.path, {quality: Number(event.target.value)}))}
            style={{accentColor: 'var(--accent-color)'}}/>
        </label>
      </div>
    </AnchoredPopover>
  </section>;
}
