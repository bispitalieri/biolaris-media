import type {CompressionQuality} from '../lib/media';
import {ActionBar} from './ActionBar';
import {useTranslation} from 'react-i18next';
import {TooltipText} from './TooltipText';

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
  onOpenOutput: (path: string) => void;
  onOpenOutputDirectory: (path: string) => void;
  parallelism: number;
  onRemove: (path: string) => void;
  onRemoveCompleted: () => void;
  onClear: () => void;
};

const qualityOptions: CompressionQuality[] = [30, 40, 50, 60, 70];

export function CompressionQueue({items, onChange, onCompress, onOpenOutput, onOpenOutputDirectory, parallelism, onRemove, onRemoveCompleted, onClear}: Readonly<Props>) {
  const {t} = useTranslation();
  const statusLabels: Record<CompressionQueueItem['status'], string> = {
    ready: t('statusReady'),
    running: t('statusRunning'),
    completed: t('statusCompleted'),
    failed: t('statusFailed'),
  };
  const hasCompleted = items.some((item) => item.status === 'completed');
  return <section className="mt-8">
    <ActionBar className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div><h2 className="text-lg font-semibold">{t('compressionQueue')}</h2><p className="text-sm text-zinc-400">{t('concurrentProcesses', {count: parallelism})}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {hasCompleted && <button onClick={onRemoveCompleted} className="rounded-lg border border-zinc-700 px-3 py-1 text-xs hover:bg-zinc-800">{t('removeCompleted')}</button>}
        {items.length > 0 && <button onClick={onClear} className="rounded-lg border border-zinc-700 px-3 py-1 text-xs hover:bg-zinc-800">{t('clearQueue')}</button>}
        <span className="rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300">{t('fileCount', {count: items.length})}</span></div>
    </ActionBar>
    {items.length === 0 ?
      <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">{t('emptyQueue')}</div> :
      <div className="space-y-3">{items.map((item) => <article key={item.path} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><TooltipText as="p" className="truncate font-medium">{item.name}</TooltipText><TooltipText as="p"
            className="truncate text-xs text-zinc-500">{item.path}</TooltipText></div>
          <label className="flex items-center gap-2 text-xs text-zinc-400">{t('quality')}
            <select aria-label={t('compressionQualityFor', {name: item.name})} value={item.quality} onChange={(e) => onChange(item.path, {quality: Number(e.target.value) as CompressionQuality})} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm">
              {qualityOptions.map((q) => <option key={q} value={q}>{q}%</option>)}
            </select>
          </label>
          <button disabled={item.status === 'running' || item.status === 'completed'} onClick={() => onCompress(item)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40">{t('compressFile')}
          </button>
          {item.status === 'completed' && item.outputPath && <>
            <button onClick={() => onOpenOutput(item.outputPath!)} className="rounded-lg border border-emerald-700 px-4 py-2 text-sm font-medium text-emerald-300 hover:bg-emerald-950/50">{t('openOutputFile')}</button>
            <button onClick={() => onOpenOutputDirectory(item.outputPath!)} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800">{t('openOutputDirectory')}</button>
          </>}
          <button onClick={() => onRemove(item.path)} disabled={item.status === 'running'} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40" aria-label={t('removeFile', {name: item.name})}>×
          </button>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{width: `${item.progress}%`}}/>
          </div>
          <span className="w-24 text-right text-xs text-zinc-400">{statusLabels[item.status]} · {item.progress}%</span></div>
        {item.error && <p className="mt-2 text-xs text-red-400">{item.error}</p>}
      </article>)}</div>}
  </section>;
}
