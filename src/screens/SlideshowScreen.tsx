import {useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faArrowDown, faArrowUp, faChevronDown, faChevronUp, faImage, faSliders, faTrash, faVideo} from '@fortawesome/free-solid-svg-icons';
import {createPortal} from 'react-dom';
import {convertFileSrc} from '@tauri-apps/api/core';
import {useTranslation} from 'react-i18next';
import {TooltipText} from '../components/TooltipText';
import {useAppSettings} from '../lib/settings';
import {DropZone} from '../components/DropZone';
import {ActionBar} from '../components/ActionBar';
import {
  enqueueSlideshow,
  getSlideshowFileInfo,
  subscribeToProgress,
  type JobUpdate,
  type SlideshowResolution,
} from '../lib/media';

type SlideshowFile = {
  path: string;
  name: string;
  kind: 'image' | 'video';
  selected: boolean;
  sizeBytes?: number;
  sizeUnavailable?: boolean;
  width?: number;
  height?: number;
  durationSeconds?: number;
  durationUnavailable?: boolean;
  previewUnavailable?: boolean;
};
type SlideshowStatus = 'ready' | 'running' | 'completed' | 'failed';
type PopoverPosition = {left: number; top: number; caret: number};

const slideshowImageExtensions = [
  'jpg', 'jpeg', 'png', 'webp', 'webp2', 'heic', 'heif', 'avif', 'jxl', 'bpg',
  'gif', 'bmp', 'tiff', 'tif', 'svg', 'ico', 'icns', 'jfif', 'pjpeg', 'pjpg',
  'psd', 'ai', 'xcf', 'tga', 'dds', 'hdr', 'exr', 'wmf', 'emf', 'eps', 'pcx',
  'dcx', 'pbm', 'pgm', 'ppm', 'pnm', 'cr2', 'cr3', 'nef', 'arw', 'sr2', 'dng',
  'rw2', 'orf', 'pef', 'raf', 'mrw', 'x3f', 'erf', '3fr', 'fff',
];
const slideshowVideoExtensions = [
  'mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'f4v', 'vob', 'ogv', 'ogm',
  'qt', 'm4v', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm2t',
  'asf', 'rm', 'rmvb', 'divx', 'xvid', 'dv', 'amv', 'mjpeg', 'mjpg', 'roq', 'yuv',
  'nut',
];
const slideshowExtensions = [...slideshowImageExtensions, ...slideshowVideoExtensions];
const videoExtensionSet = new Set(slideshowVideoExtensions);

function basename(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString(undefined, {maximumFractionDigits: 1})} ${units[unit]}`;
}

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return [hours, minutes, remainder].map((value) => String(value).padStart(2, '0')).join(':');
}

function defaultOutputName(path: string) {
  if (!path) return 'slideshow';
  const name = basename(path).replace(/\.[^./\\]*$/, '');
  return `${name}-slideshow`;
}

export function SlideshowScreen() {
  const {t, i18n} = useTranslation();
  const {settings} = useAppSettings();
  const [files, setFiles] = useState<SlideshowFile[]>([]);
  const [resolution, setResolution] = useState<SlideshowResolution>('1080p');
  const [secondsPerSlide, setSecondsPerSlide] = useState(3);
  const [outputName, setOutputName] = useState('');
  const [status, setStatus] = useState<SlideshowStatus>('ready');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [outputPath, setOutputPath] = useState<string | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<PopoverPosition>({left: 12, top: 12, caret: 18});
  const optionsTriggerRef = useRef<HTMLButtonElement>(null);
  const optionsPopoverRef = useRef<HTMLDivElement>(null);
  const jobId = useRef<string | null>(null);
  const pendingUpdates = useRef<Record<string, JobUpdate>>({});
  const selectedFiles = files.filter((file) => file.selected);
  const isRunning = status === 'running';
  const totalSeconds = selectedFiles.reduce((total, file) => total + (file.kind === 'image' ? secondsPerSlide : file.durationSeconds ?? 0), 0);
  const videoDurationUnavailable = selectedFiles.some((file) => file.kind === 'video' && file.durationUnavailable);
  const videoDurationLoading = selectedFiles.some((file) => file.kind === 'video' && file.durationSeconds === undefined && !file.durationUnavailable);
  const formatNumber = (value: number) => new Intl.NumberFormat(i18n.language, {maximumFractionDigits: 1}).format(value);
  const formatSeconds = (value: number) => t('slideshowSecondsShort', {value: formatNumber(value)});

  const updatePopoverPosition = useCallback(() => {
    const trigger = optionsTriggerRef.current;
    const popover = optionsPopoverRef.current;
    if (!trigger || !popover) return;

    const triggerBounds = trigger.getBoundingClientRect();
    const popoverBounds = popover.getBoundingClientRect();
    const margin = 12;
    const centeredLeft = triggerBounds.left + triggerBounds.width / 2 - popoverBounds.width / 2;
    const left = Math.max(margin, Math.min(centeredLeft, window.innerWidth - popoverBounds.width - margin));
    const caret = Math.max(18, Math.min(triggerBounds.left + triggerBounds.width / 2 - left, popoverBounds.width - 18));
    setPopoverPosition({
      left,
      top: Math.max(margin, triggerBounds.top - popoverBounds.height - 12),
      caret,
    });
  }, []);

  useLayoutEffect(() => {
    if (!optionsOpen) return;
    updatePopoverPosition();
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [optionsOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!optionsOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)
        || optionsTriggerRef.current?.contains(target)
        || optionsPopoverRef.current?.contains(target)) return;
      setOptionsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOptionsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [optionsOpen]);

  const applyUpdate = useCallback((update: JobUpdate) => {
    setStatus(update.status);
    setProgress(update.progress);
    setError(update.error ?? null);
    if (update.outputPath) setOutputPath(update.outputPath);
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;
    subscribeToProgress((update) => {
      if (update.id !== jobId.current) {
        pendingUpdates.current[update.id] = update;
        return;
      }
      applyUpdate(update);
    }).then((fn) => {
      if (active) unlisten = fn;
      else fn();
    }).catch(() => {
      // If the event listener fails, progress updates won't be shown,
      // but the conversion jobs will still complete in the background.
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [applyUpdate]);

  const updateFile = useCallback((path: string, update: Partial<SlideshowFile>) => {
    setFiles((current) => current.map((file) => file.path === path ? {...file, ...update} : file));
  }, []);

  const addFiles = useCallback((paths: string[]) => {
    const additions = [...new Set(paths)].map((path): SlideshowFile => {
      const extension = basename(path).split('.').pop()?.toLowerCase() ?? '';
      return {path, name: basename(path), kind: videoExtensionSet.has(extension) ? 'video' : 'image', selected: true};
    });
    setFiles((current) => {
      const existing = new Set(current.map((file) => file.path));
      return [...current, ...additions.filter((file) => !existing.has(file.path))];
    });
    void getSlideshowFileInfo(additions.map((file) => file.path))
      .then((info) => info.forEach((file) => updateFile(file.path, {sizeBytes: file.sizeBytes, sizeUnavailable: false})))
      .catch(() => additions.forEach((file) => updateFile(file.path, {sizeUnavailable: true})));
    setError(null);
    setOutputPath(null);
    setStatus((current) => current === 'failed' || current === 'completed' ? 'ready' : current);
    setProgress(0);
  }, [updateFile]);

  const updateSelection = (path: string, selected: boolean) => {
    setFiles((current) => current.map((file) => file.path === path ? {...file, selected} : file));
    setOutputPath(null);
    setError(null);
    setProgress(0);
    setStatus((current) => current === 'completed' || current === 'failed' ? 'ready' : current);
  };

  const removeFile = (path: string) => {
    setFiles((current) => current.filter((file) => file.path !== path));
    setOutputPath(null);
    setError(null);
    setProgress(0);
    setStatus((current) => current === 'completed' || current === 'failed' ? 'ready' : current);
  };

  const moveFile = (path: string, direction: -1 | 1) => {
    setFiles((current) => {
      const index = current.findIndex((file) => file.path === path);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setOutputPath(null);
    setError(null);
    setProgress(0);
    setStatus((current) => current === 'completed' || current === 'failed' ? 'ready' : current);
  };

  const clear = () => {
    setFiles([]);
    setStatus('ready');
    setProgress(0);
    setError(null);
    setOutputPath(null);
  };

  const createSlideshow = async () => {
    if (isRunning || !selectedFiles.length) return;
    setOptionsOpen(false);
    setStatus('running');
    setProgress(0);
    setError(null);
    setOutputPath(null);
    jobId.current = null;
    try {
      const id = await enqueueSlideshow({
        filePaths: selectedFiles.map((file) => file.path),
        outputName: outputName.trim(),
        resolution,
        secondsPerSlide,
        autoRenameOutputs: settings.general.autoRenameOutputs,
      });
      jobId.current = id;
      const early = pendingUpdates.current[id];
      if (early) {
        delete pendingUpdates.current[id];
        applyUpdate(early);
      }
    } catch (reason) {
      setStatus('failed');
      setError(String(reason));
    }
  };

  const statusLabel = status === 'running' ? t('statusRunning')
    : status === 'completed' ? t('statusCompleted')
      : status === 'failed' ? t('statusFailed') : t('statusReady');

  return (
    <>
      <header className="mb-8">
        <h1 className="text-xl font-bold tracking-tight">{t('slideshowTitle')}</h1>
        <p className="text-sm text-zinc-500">{t('slideshowDescription')}</p>
      </header>

      <DropZone
        onFiles={addFiles}
        allowedExtensions={slideshowExtensions}
        multiple
        title={t('slideshowDropTitle')}
        description={t('slideshowDropDescription')}
      />

      <section className="mt-6" aria-label={t('slideshowFiles')}>
        {files.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">{t('slideshowEmpty')}</div>
        ) : (
          <div className="space-y-2">
            {files.map((file, index) => (
              <article key={file.path} className={`flex items-center gap-3 rounded-xl border px-3 py-3 transition ${file.selected ? 'border-violet-700/50 bg-violet-950/20' : 'border-zinc-800 bg-zinc-900/60'}`}>
                <input type="checkbox" aria-label={t('slideshowSelectFile', {name: file.name})} checked={file.selected} disabled={isRunning} onChange={(event) => updateSelection(file.path, event.target.checked)} className="h-4 w-4 disabled:opacity-50" style={{accentColor: 'var(--accent-color)'}}/>
                <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                  {file.previewUnavailable ? (
                    <div className="grid h-full w-full place-items-center text-zinc-400">
                      <FontAwesomeIcon icon={file.kind === 'video' ? faVideo : faImage} aria-hidden="true"/>
                    </div>
                  ) : file.kind === 'video' ? (
                    <video
                      src={convertFileSrc(file.path)}
                      preload="metadata"
                      muted
                      playsInline
                      aria-label={t('slideshowPreview', {name: file.name})}
                      className="h-full w-full object-cover"
                      onLoadedMetadata={(event) => {
                        const video = event.currentTarget;
                        const duration = video.duration;
                        updateFile(file.path, {
                          width: video.videoWidth,
                          height: video.videoHeight,
                          durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : undefined,
                          durationUnavailable: !Number.isFinite(duration) || duration <= 0,
                          previewUnavailable: false,
                        });
                        if (Number.isFinite(duration) && duration > 0) video.currentTime = Math.min(0.1, duration / 2);
                      }}
                      onError={() => updateFile(file.path, {previewUnavailable: true, durationUnavailable: true})}
                    />
                  ) : (
                    <img
                      src={convertFileSrc(file.path)}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                      onLoad={(event) => updateFile(file.path, {
                        width: event.currentTarget.naturalWidth,
                        height: event.currentTarget.naturalHeight,
                        previewUnavailable: false,
                      })}
                      onError={() => updateFile(file.path, {previewUnavailable: true})}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {file.kind === 'video' && <FontAwesomeIcon icon={faVideo} className="shrink-0 text-[10px] text-zinc-400" aria-hidden="true"/>}
                    <TooltipText as="p" className="truncate text-sm font-medium">{file.name}</TooltipText>
                  </div>
                  <p className="truncate text-xs text-zinc-500">
                    {file.width && file.height ? `${file.width} × ${file.height}` : file.previewUnavailable ? t('slideshowDimensionsUnavailable') : t('slideshowInfoLoading')}
                    <span aria-hidden="true"> · </span>
                    {file.sizeBytes !== undefined ? formatSize(file.sizeBytes) : file.sizeUnavailable ? t('slideshowInfoUnavailable') : t('slideshowInfoLoading')}
                    {file.kind === 'video' && file.durationSeconds !== undefined && ` · ${formatDuration(file.durationSeconds)}`}
                  </p>
                  <TooltipText as="p" className="truncate text-xs text-zinc-500">{file.path}</TooltipText>
                </div>
                <span className="hidden text-xs text-zinc-500 sm:inline">{index + 1}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" aria-label={t('slideshowMoveUp', {name: file.name})} onClick={() => moveFile(file.path, -1)} disabled={index === 0 || isRunning} className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"><FontAwesomeIcon icon={faArrowUp} className="text-xs"/></button>
                  <button type="button" aria-label={t('slideshowMoveDown', {name: file.name})} onClick={() => moveFile(file.path, 1)} disabled={index === files.length - 1 || isRunning} className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"><FontAwesomeIcon icon={faArrowDown} className="text-xs"/></button>
                  <button type="button" aria-label={t('removeFile', {name: file.name})} onClick={() => removeFile(file.path)} disabled={isRunning} className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-red-950/60 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30"><FontAwesomeIcon icon={faTrash} className="text-xs"/></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {(isRunning || status === 'completed') && <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4" aria-live="polite">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>{statusLabel}</span>
          <span className="text-zinc-400">{progress}%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{width: `${progress}%`}}/>
        </div>
        {outputPath && <p className="mt-3 break-all text-xs text-zinc-400">{t('slideshowOutput')}: {outputPath}</p>}
      </section>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}

      <ActionBar position="bottom" className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t('slideshowFiles')}</h2>
          <p className="truncate text-sm text-zinc-400">
            {t('slideshowSelectedCount', {selected: selectedFiles.length, total: files.length})}
            <span aria-hidden="true"> · </span>
            {videoDurationUnavailable
              ? t('slideshowInfoUnavailable')
              : videoDurationLoading
                ? t('slideshowInfoLoading')
                : t('slideshowDurationSummary', {total: formatNumber(totalSeconds)})}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            ref={optionsTriggerRef}
            type="button"
            aria-expanded={optionsOpen}
            aria-controls="slideshow-options-popover"
            onClick={() => setOptionsOpen((open) => !open)}
            disabled={isRunning}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>
            {t('slideshowOptions')}
          </button>
          <button type="button" onClick={clear} disabled={!files.length || isRunning} className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40">
            <FontAwesomeIcon icon={faTrash} aria-hidden="true"/>
            {t('clear')}
          </button>
          <button type="button" onClick={() => void createSlideshow()} disabled={!selectedFiles.length || isRunning} className="rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 accent-fill">
            {isRunning ? t('slideshowCreating') : t('createSlideshow')}
          </button>
        </div>
      </ActionBar>

      {optionsOpen && createPortal(
        <div
          id="slideshow-options-popover"
          ref={optionsPopoverRef}
          role="dialog"
          aria-labelledby="slideshow-options-title"
          className="slideshow-options-popover fixed z-50 w-[22rem] max-w-[calc(100vw-24px)] rounded-[14px] p-4"
          style={{
            left: `${popoverPosition.left}px`,
            top: `${popoverPosition.top}px`,
            '--popover-caret-left': `${popoverPosition.caret}px`,
          } as CSSProperties}
        >
          <div className="overflow-y-auto" style={{maxHeight: 'calc(100vh - 60px)'}}>
            <h2 id="slideshow-options-title" className="mb-4 text-sm font-semibold">{t('slideshowOptions')}</h2>

            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>{t('slideshowResolution')}</span>
              <span className="relative">
                <select
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value as SlideshowResolution)}
                  disabled={isRunning}
                  className="accent-focus w-full appearance-none rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 pr-9 text-sm text-zinc-100 disabled:opacity-50"
                >
                  <option value="720p">720p · 1280 × 720</option>
                  <option value="1080p">1080p · 1920 × 1080</option>
                  <option value="4k">4K · 3840 × 2160</option>
                  <option value="match-image">{t('slideshowMatchImage')}</option>
                </select>
                <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[9px] leading-[7px] text-zinc-400">
                  <FontAwesomeIcon icon={faChevronUp} className="block"/>
                  <FontAwesomeIcon icon={faChevronDown} className="block"/>
                </span>
              </span>
            </label>

            <label className="mt-4 flex flex-col gap-2 text-sm font-medium">
              <span className="flex items-center justify-between gap-3">
                <span>{t('slideshowSecondsPerImage')}</span>
                <span className="rounded-md bg-zinc-800 px-2 py-1 text-xs font-normal text-zinc-300">{formatSeconds(secondsPerSlide)}</span>
              </span>
              <input
                aria-label={t('slideshowSecondsPerImage')}
                type="range"
                min="1"
                max="30"
                step="0.5"
                value={secondsPerSlide}
                disabled={isRunning}
                onChange={(event) => setSecondsPerSlide(Number(event.target.value))}
                className="w-full disabled:opacity-50"
                style={{accentColor: 'var(--accent-color)'}}
              />
              <span className="flex justify-between text-xs font-normal text-zinc-500"><span>{formatSeconds(1)}</span><span>{formatSeconds(30)}</span></span>
            </label>

            <div className="mt-4 flex flex-col gap-2 text-sm font-medium">
              <label htmlFor="slideshow-output-name">{t('slideshowOutputName')}</label>
              <span className="flex">
                <input
                  id="slideshow-output-name"
                  type="text"
                  value={outputName}
                  maxLength={240}
                  disabled={isRunning}
                  placeholder={defaultOutputName(selectedFiles[0]?.path ?? files[0]?.path ?? '')}
                  onChange={(event) => setOutputName(event.target.value.replace(/\.mp4$/i, ''))}
                  aria-describedby="slideshow-output-name-note"
                  className="accent-focus min-w-0 flex-1 rounded-l-lg border border-r-0 border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 disabled:opacity-50"
                />
                <span aria-hidden="true" className="inline-flex items-center rounded-r-lg border border-zinc-700 bg-zinc-700/70 px-3 text-sm text-zinc-300">.mp4</span>
              </span>
              <p id="slideshow-output-name-note" className="text-xs font-normal leading-relaxed text-zinc-500">{t('slideshowOutputNameNote')}</p>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
