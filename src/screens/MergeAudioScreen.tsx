import {useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {convertFileSrc} from '@tauri-apps/api/core';
import {faFolderOpen, faGripVertical, faMusic, faPause, faPlay, faSliders, faTrash, faTriangleExclamation} from '@fortawesome/free-solid-svg-icons';
import {useTranslation} from 'react-i18next';
import {TooltipText} from '@/components/TooltipText';
import {useAppSettings} from '@/providers/SettingsProvider';
import {DropZone} from '@/components/DropZone';
import {AnchoredPopover} from '@/components/AnchoredPopover';
import {StickyActionBar} from '@/components/StickyActionBar';
import {
  enqueueMergeAudio,
  openOutputDirectory,
  openOutputFile,
  prepareAudioPreview,
  probeAudioFile,
  showInFinder,
  type JobUpdate,
  type MergeAudioFormat,
} from '@/lib/media';
import {getBasename, getFileExtension, removeFileExtension} from '@/lib/fileUtils';
import {useJobProgress} from '@/hooks/useJobProgress';
import {formatDuration} from '@/lib/format';

type AudioTrack = {
  path: string;
  name: string;
  status: 'checking' | 'ready' | 'invalid';
  duration?: number;
  error?: string;
};
type JobStatus = 'ready' | 'running' | 'completed' | 'failed';
type AudioPreview = {path: string; trackPath: string; name: string};
const formats: Exclude<MergeAudioFormat, 'first'>[] = ['mp3', 'm4a', 'm4b', 'aac', 'wav', 'aiff', 'flac', 'ogg', 'opus', 'ac3'];
const normalizeFormat = (ext: string): Exclude<MergeAudioFormat, 'first'> | null => {
  if (ext === 'oga') return 'ogg';
  if (ext === 'aif') return 'aiff';
  if (ext === 'm4r' || ext === 'alac') return 'm4a';
  if (ext === 'adts') return 'aac';
  return formats.includes(ext as typeof formats[number]) ? ext as typeof formats[number] : null;
};

export function MergeAudioScreen() {
  const {t} = useTranslation('merge-audio');
  const {settings, updateSettings} = useAppSettings();
  const [tracks, setTracks] = useState<AudioTrack[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [format, setFormat] = useState<MergeAudioFormat>(settings.mergeAudio.format);
  const [addChapterMarkers, setAddChapterMarkers] = useState(settings.mergeAudio.addChapterMarkers);
  const [outputName, setOutputName] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [status, setStatus] = useState<JobStatus>('ready');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [outputPath, setOutputPath] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [previewTrack, setPreviewTrack] = useState<AudioPreview | null>(null);
  const [playingPath, setPlayingPath] = useState<string | null>(null);
  const [previewLoadingPath, setPreviewLoadingPath] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioSourceRef = useRef<HTMLSourceElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);
  const previewRequest = useRef(0);
  const {registerJob, clearJobs} = useJobProgress();
  const [draggedPath, setDraggedPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{path: string; position: 'before' | 'after'} | null>(null);
  const dragSession = useRef<{path: string; pointerId: number} | null>(null);
  const selectedRef = useRef(selectedPaths);
  selectedRef.current = selectedPaths;
  const running = status === 'running';
  const firstFormat = normalizeFormat(getFileExtension(tracks[0]?.path ?? '')) ?? 'm4a';
  const outputFormat = format === 'first' ? firstFormat : format;
  const defaultName = tracks[0] ? `${removeFileExtension(getBasename(tracks[0].path))} (merged)` : 'merged-audio';
  const invalidTracks = tracks.filter((track) => track.status === 'invalid');
  const canMerge = tracks.length >= 2 && tracks.every((track) => track.status === 'ready') && !running;

  const stopPreview = () => {
    previewRequest.current++;
    audioRef.current?.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audioRef.current?.load();
    setPreviewTrack(null);
    setPlayingPath(null);
    setPreviewLoadingPath(null);
    setPreviewError(null);
    setPreviewTime(0);
    setPreviewDuration(0);
  };

  const togglePreview = async (track: AudioTrack) => {
    if (track.status !== 'ready' || running) return;
    const audio = audioRef.current;
    if (previewTrack?.trackPath === track.path && audio) {
      if (audio.paused) {
        setPreviewError(null);
        const request = previewRequest.current;
        void audio.play().catch((reason: unknown) => {
          if (request === previewRequest.current && audio.paused) {
            setPreviewError(t('previewError', {error: String(reason)}));
          }
        });
      } else {
        audio.pause();
      }
      return;
    }

    const request = ++previewRequest.current;
    audio?.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audio?.load();
    setPreviewTrack(null);
    setPlayingPath(null);
    setPreviewError(null);
    setPreviewLoadingPath(track.path);
    try {
      const path = await prepareAudioPreview(track.path);
      if (request !== previewRequest.current) return;
      setPreviewTrack({path, trackPath: track.path, name: track.name});
    } catch (reason) {
      if (request === previewRequest.current) {
        setPreviewError(t('previewError', {error: String(reason)}));
      }
    } finally {
      if (request === previewRequest.current) setPreviewLoadingPath(null);
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    const source = audioSourceRef.current;
    if (!audio || !source || !previewTrack) return;
    if (getFileExtension(previewTrack.trackPath) === 'm4b') {
      source.type = 'audio/mp4';
    } else {
      source.removeAttribute('type');
    }
    source.src = convertFileSrc(previewTrack.path);
    audio.load();
    const request = previewRequest.current;
    void audio.play().catch((reason: unknown) => {
      if (request === previewRequest.current && audio.paused) {
        setPreviewError(t('previewError', {error: String(reason)}));
      }
    });
  }, [previewTrack, t]);

  useEffect(() => () => {
    previewRequest.current++;
    audioRef.current?.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audioRef.current?.load();
  }, []);

  const changed = () => {
    setError(null);
    setOutputPath(null);
    setProgress(0);
    setStatus((current) => current === 'completed' || current === 'failed' ? 'ready' : current);
  };

  const applyUpdate = useCallback((update: JobUpdate) => {
    setStatus(update.status);
    setProgress(update.progress);
    setError(update.error ?? null);
    if (update.outputPath) setOutputPath(update.outputPath);
  }, []);


  useEffect(() => {
    setFormat(settings.mergeAudio.format);
    setAddChapterMarkers(settings.mergeAudio.addChapterMarkers);
  }, [settings.mergeAudio.format, settings.mergeAudio.addChapterMarkers]);

  const setMergeFormat = (next: MergeAudioFormat) => {
    setFormat(next);
    updateSettings((current) => ({...current, mergeAudio: {...current.mergeAudio, format: next}}));
    changed();
  };
  const setChapterMarkers = (next: boolean) => {
    setAddChapterMarkers(next);
    updateSettings((current) => ({...current, mergeAudio: {...current.mergeAudio, addChapterMarkers: next}}));
    changed();
  };

  const addAudio = useCallback((paths: string[]) => {
    const existing = new Set(tracks.map(({path}) => path));
    const additions = paths
      .filter((path) => !existing.has(path))
      .map((path) => ({path, name: getBasename(path), status: 'checking' as const}));
    if (!additions.length) return;
    setTracks((current) => [...current, ...additions.filter(({path}) => !current.some((track) => track.path === path))]);
    setError(null);
    setOutputPath(null);
    setProgress(0);
    setStatus((current) => current === 'completed' || current === 'failed' ? 'ready' : current);
    for (const {path} of additions) {
      void probeAudioFile(path).then((info) => {
        setTracks((current) => current.map((track) => track.path === path
          ? {...track, status: 'ready', duration: info.duration, error: undefined}
          : track));
      }).catch((reason: unknown) => {
        setTracks((current) => current.map((track) => track.path === path
          ? {...track, status: 'invalid', error: String(reason)}
          : track));
      });
    }
  }, [tracks]);

  const removePaths = (paths: string[]) => {
    if ((previewTrack && paths.includes(previewTrack.trackPath))
      || (previewLoadingPath && paths.includes(previewLoadingPath))) stopPreview();
    setTracks((current) => current.filter((track) => !paths.includes(track.path)));
    setSelectedPaths((current) => current.filter((path) => !paths.includes(path)));
    changed();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (running || !['Delete', 'Backspace'].includes(event.key)) return;
      const target = event.target;
      if (target instanceof HTMLElement
        && (target.isContentEditable
          || (target instanceof HTMLInputElement && target.type !== 'checkbox')
          || ['TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (!selectedRef.current.length) return;
      event.preventDefault();
      removePaths(selectedRef.current);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [running]);

  const moveTrack = (sourcePath: string, targetPath: string, position: 'before' | 'after') => {
    if (sourcePath === targetPath) return;
    const from = tracks.findIndex(({path}) => path === sourcePath);
    const to = tracks.findIndex(({path}) => path === targetPath);
    if (from < 0 || to < 0) return;
    const next = [...tracks];
    const [moved] = next.splice(from, 1);
    const targetIndex = next.findIndex(({path}) => path === targetPath);
    next.splice(targetIndex + (position === 'after' ? 1 : 0), 0, moved);
    if (next.every((track, index) => track.path === tracks[index]?.path)) return;
    setTracks(next);
    changed();
  };

  const getDropTarget = (x: number, y: number) => {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-audio-track-path]');
    const path = row?.dataset.audioTrackPath;
    if (!row || !path) return null;
    const bounds = row.getBoundingClientRect();
    return {path, position: y < bounds.top + bounds.height / 2 ? 'before' : 'after'} as const;
  };

  const startTrackDrag = (event: ReactPointerEvent<HTMLButtonElement>, path: string) => {
    if (running || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragSession.current = {path, pointerId: event.pointerId};
    setDraggedPath(path);
    setDropTarget(null);
  };

  const updateTrackDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragSession.current?.pointerId !== event.pointerId) return;
    const target = getDropTarget(event.clientX, event.clientY);
    const nextTarget = target && target.path !== dragSession.current.path ? target : null;
    setDropTarget((current) => current?.path === nextTarget?.path && current?.position === nextTarget?.position
      ? current
      : nextTarget);
  };

  const finishTrackDrag = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const session = dragSession.current;
    if (session?.pointerId !== event.pointerId) return;
    const target = cancelled ? null : getDropTarget(event.clientX, event.clientY);
    if (target) moveTrack(session.path, target.path, target.position);
    dragSession.current = null;
    setDraggedPath(null);
    setDropTarget(null);
  };

  const merge = async () => {
    if (!canMerge) return;
    stopPreview();
    setStatus('running');
    setProgress(0);
    setError(null);
    setOutputPath(null);
    clearJobs();
    try {
      const id = await enqueueMergeAudio({
        audioPaths: tracks.map(({path}) => path),
        outputName: outputName.trim(),
        format: outputFormat,
        addChapterMarkers: addChapterMarkers && outputFormat === 'm4b',
        autoRenameOutputs: settings.general.autoRenameOutputs,
      });
      registerJob(id, applyUpdate);
    } catch (reason) {
      setStatus('failed');
      setError(String(reason));
    }
  };

  return <>
    <header className="mb-8">
      <h1 className="text-xl font-bold tracking-tight">{t('mergeAudioTitle')}</h1>
      <p className="text-sm text-zinc-500">{t('description')}</p>
    </header>
    <DropZone onFiles={addAudio} audioOnly multiple title={t('audioDropTitle')} description={t('audioDropDescription')}/>
    <p className="mt-3 text-sm text-zinc-400">{t('losslessNote')}</p>

    {(running || status === 'completed') && <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4" aria-live="polite">
      <div className="flex justify-between text-sm">
        <span>{running ? t('running') : t('statusCompleted')}</span>
        <span className="text-zinc-400">{progress}%</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
        <div className="h-full rounded-full bg-violet-500 transition-all" style={{width: `${progress}%`}}/>
      </div>
      {outputPath && <>
        <p className="mt-3 break-all text-xs text-zinc-400">{t('slideshowOutput')}: {outputPath}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => { setOpenError(null); void openOutputFile(outputPath).catch((reason) => setOpenError(String(reason))); }} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800">{t('openOutputFile')}</button>
          <button type="button" onClick={() => { setOpenError(null); void openOutputDirectory(outputPath).catch((reason) => setOpenError(String(reason))); }} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800">{t('openOutputDirectory')}</button>
        </div>
      </>}
    </section>}
    {openError && <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{openError}</p>}
    {error && <p role="alert" className="mt-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}

    <section className="mt-6">
      {invalidTracks.length > 0 && <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-orange-700/50 bg-orange-950/30 px-4 py-3 text-sm text-orange-300">
        <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 shrink-0"/>
        {t('invalidFiles', {count: invalidTracks.length})}
      </p>}
      {tracks.length === 0 ? <div className="rounded-xl border border-zinc-800 p-8 text-center text-sm text-zinc-500">{t('empty')}</div> :
        <div className="space-y-2">
          {tracks.map((track, index) => <article key={track.path} data-audio-track-path={track.path}
            className={`flex items-center gap-3 rounded-xl border px-3 py-3 transition ${
              draggedPath === track.path
                ? 'scale-[0.99] border-violet-400 opacity-40'
                : dropTarget?.path === track.path
                  ? dropTarget.position === 'before'
                    ? 'border-t-2 border-t-violet-400 bg-violet-950/30'
                    : 'border-b-2 border-b-violet-400 bg-violet-950/30'
                  : selectedPaths.includes(track.path)
                    ? 'border-violet-600/70 bg-violet-950/20'
                    : 'border-zinc-800 bg-zinc-900/60'
            }`}>
            <input type="checkbox" aria-label={t('select', {name: track.name})} checked={selectedPaths.includes(track.path)} disabled={running} onChange={() => setSelectedPaths((current) => current.includes(track.path)
              ? current.filter((path) => path !== track.path)
              : [...current, track.path])} className="accent-violet-500"/>
            <button
              type="button"
              draggable={false}
              disabled={running}
              aria-label={t('reorder', {name: track.name})}
              title={t('reorder', {name: track.name})}
              onPointerDown={(event) => startTrackDrag(event, track.path)}
              onPointerMove={updateTrackDrag}
              onPointerUp={(event) => finishTrackDrag(event)}
              onPointerCancel={(event) => finishTrackDrag(event, true)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowUp' && index > 0) {
                  event.preventDefault();
                  moveTrack(track.path, tracks[index - 1].path, 'before');
                } else if (event.key === 'ArrowDown' && index < tracks.length - 1) {
                  event.preventDefault();
                  moveTrack(track.path, tracks[index + 1].path, 'after');
                }
              }}
              className="grid h-8 w-8 shrink-0 touch-none place-items-center rounded-md text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 active:cursor-grabbing disabled:cursor-not-allowed"
            >
              <FontAwesomeIcon icon={faGripVertical} aria-hidden="true" className="cursor-grab"/>
            </button>
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-zinc-800 text-zinc-400"><FontAwesomeIcon icon={faMusic}/></div>
            <div className="min-w-0 flex-1">
              <TooltipText as="p" className="truncate text-sm font-medium">{track.name}</TooltipText>
              <TooltipText as="p" className="truncate text-xs text-zinc-500">{track.path}</TooltipText>
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-500">
                <input
                  type="range"
                  min={0}
                  max={track.duration ?? 0}
                  step={0.1}
                  value={previewTrack?.trackPath === track.path ? Math.min(previewTime, track.duration ?? 0) : 0}
                  aria-label={t('seek', {name: track.name})} disabled={!track.duration || track.status !== 'ready'}
                  onPointerDown={() => {
                    if (previewTrack?.trackPath !== track.path) void togglePreview(track);
                  }}
                  onChange={(event) => {
                    const time = Number(event.currentTarget.value);
                    setPreviewTime(time);
                    if (audioRef.current) audioRef.current.currentTime = time;
                  }}
                  className="audio-progress h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed disabled:opacity-40"
                  style={{background: `linear-gradient(to right, #71717a 0%, #71717a ${track.duration ? ((previewTrack?.trackPath === track.path ? previewTime : 0) / track.duration) * 100 : 0}%, #09090b ${track.duration ? ((previewTrack?.trackPath === track.path ? previewTime : 0) / track.duration) * 100 : 0}%, #09090b 100%)`}}
                />
                <span className="shrink-0 tabular-nums">{formatDuration(previewTrack?.trackPath === track.path ? previewTime : 0)} / {formatDuration(track.duration ?? 0)}</span>
              </div>
              {track.status === 'checking' && <p className="mt-1 text-xs text-zinc-400">{t('checking')}</p>}
              {track.status === 'invalid' && <p className="mt-1 text-xs text-orange-300">{t('unreadable', {error: track.error})}</p>}
            </div>
            <span className="shrink-0 text-xs text-zinc-500">{index + 1}</span>
            <button
              type="button"
              aria-label={playingPath === track.path ? t('pause', {name: track.name}) : t('play', {name: track.name})}
              title={playingPath === track.path ? t('pause', {name: track.name}) : t('play', {name: track.name})}
              disabled={track.status !== 'ready' || running || previewLoadingPath === track.path}
              onClick={() => void togglePreview(track)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-violet-300 hover:bg-violet-950/60 hover:text-violet-200 disabled:opacity-30"
            >
              <FontAwesomeIcon icon={playingPath === track.path ? faPause : faPlay} className="text-xs"/>
            </button>
            <button type="button" aria-label={t('showInFinder')} title={t('showInFinder')} onClick={() => void showInFinder(track.path).catch((reason) => setOpenError(String(reason)))} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
              <FontAwesomeIcon icon={faFolderOpen} className="text-xs"/>
            </button>
            <button type="button" aria-label={t('removeFile', {name: track.name})} onClick={() => removePaths([track.path])} disabled={running} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-red-950/60 hover:text-red-300 disabled:opacity-30">
              <FontAwesomeIcon icon={faTrash} className="text-xs"/>
            </button>
          </article>)}
        </div>}
      <audio
        ref={audioRef}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(event) => {
          setPreviewDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
          setPreviewError(null);
        }}
        onTimeUpdate={(event) => setPreviewTime(event.currentTarget.currentTime)}
        onPlay={() => {
          setPlayingPath(previewTrack?.trackPath ?? null);
          setPreviewError(null);
        }}
        onPause={() => setPlayingPath(null)}
        onError={(event) => {
          const audio = event.currentTarget;
          const source = audioSourceRef.current;
          if (!previewTrack
            || !source?.src
            || audio.currentSrc !== source.src
            || !audio.paused
            || audio.error?.code === 1) return;
          setPlayingPath(null);
          setPreviewError(t('previewError', {error: t('unsupportedPreview')}));
        }}
      >
        <source ref={audioSourceRef}/>
        <track
          kind="captions"
          src="data:text/vtt;charset=utf-8,WEBVTT"
          srcLang="en"
          label="No captions"
        />
      </audio>
      {previewError && <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{previewError}</p>}
      {selectedPaths.length > 0 && <p className="mt-2 text-xs text-zinc-500">{t('selectedCount', {count: selectedPaths.length})}</p>}
      <StickyActionBar className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-400">{t('count', {count: tracks.length})}</p>
          <p className="text-xs text-zinc-500">{t('listHint')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            ref={optionsButtonRef}
            type="button"
            aria-expanded={optionsOpen}
            aria-controls="merge-audio-options-popover"
            aria-label={t('options')}
            title={t('options')}
            disabled={running}
            onClick={() => setOptionsOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-100 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>
            <span>{t('options')}</span>
          </button>
          <AnchoredPopover
            open={optionsOpen}
            onClose={() => setOptionsOpen(false)}
            triggerRef={optionsButtonRef}
            id="merge-audio-options-popover"
            labelledBy="merge-audio-options-title"
          >
            <h2 id="merge-audio-options-title" className="mb-4 text-sm font-semibold">{t('options')}</h2>
            <div className="grid gap-4">
              <label className="flex flex-col gap-2 text-sm font-medium">
                <span>{t('outputFormat')}</span>
                <select value={format} disabled={running} onChange={(event) => setMergeFormat(event.target.value as MergeAudioFormat)} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-zinc-100 disabled:opacity-50">
                  <option value="first">{t('sameAsFirst', {format: outputFormat.toUpperCase()})}</option>
                  {formats.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-2 text-sm font-medium">
                <span>{t('outputName')}</span>
                <span className="flex">
                  <input type="text" value={outputName} maxLength={240} disabled={running} placeholder={defaultName}
                    onChange={(event) => {
                      setOutputName(event.target.value.replace(new RegExp(String.raw`\.${outputFormat}$`, 'i'), ''));
                      changed();
                    }}
                    className="min-w-0 flex-1 rounded-l-lg border border-r-0 border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 disabled:opacity-50"/>
                  <span className="inline-flex items-center rounded-r-lg border border-zinc-700 bg-zinc-700/70 px-3 text-sm text-zinc-300">.{outputFormat}</span>
                </span>
              </label>
              {outputFormat === 'm4b' && <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input type="checkbox" checked={addChapterMarkers} disabled={running} onChange={(event) => setChapterMarkers(event.target.checked)} className="accent-violet-500"/>
                {t('chapterMarkers')}
              </label>}
            </div>
          </AnchoredPopover>
          <button type="button" disabled={!tracks.length || running} onClick={() => {
            stopPreview();
            setTracks([]);
            setSelectedPaths([]);
            setOutputName('');
            changed();
          }} className="inline-flex items-center gap-2 rounded-lg border border-red-900/70 px-3 py-2 text-sm text-red-200 disabled:cursor-not-allowed disabled:opacity-40">
            <FontAwesomeIcon icon={faTrash} aria-hidden="true" className="text-red-600"/>
            <span>{t('clear')}</span>
          </button>
          <button type="button" disabled={!canMerge} onClick={() => void merge()} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white! transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40">
            <FontAwesomeIcon icon={faMusic} aria-hidden="true" className="text-white" />
            {running ? t('running') : t('action')}
          </button>
        </div>
      </StickyActionBar>
    </section>
  </>;
}
