import {useCallback, useEffect, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {convertFileSrc} from '@tauri-apps/api/core';
import {faBookOpen, faFolderOpen, faPause, faPlay, faSliders, faTrash} from '@fortawesome/free-solid-svg-icons';
import {useTranslation} from 'react-i18next';
import {TooltipText} from '@/components/TooltipText';
import {useAppSettings} from '@/providers/SettingsProvider';
import {DropZone} from '@/components/DropZone';
import {AnchoredPopover} from '@/components/AnchoredPopover';
import {StickyActionBar} from '@/components/StickyActionBar';
import {
  enqueueSplitByChapter,
  openOutputDirectory,
  prepareAudioPreview,
  probeChapters,
  type ChapterFileInfo,
  type ChapterOutputFormat,
  type JobUpdate
} from '@/lib/media';
import {getBasename, getFileExtension} from '@/lib/fileUtils';
import {useJobProgress} from '@/hooks/useJobProgress';
import {formatDuration} from '@/lib/format';

type Status = 'ready' | 'running' | 'completed' | 'failed';
type Selection = {path: string; name: string};
type ChapterPreview = {index: number; start: number; end: number};
const supportedExtensions = [
  'mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'f4v', 'vob', 'ogv', 'ogm', 'qt',
  'm4v', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm2t', 'asf', 'rm',
  'rmvb', 'divx', 'xvid', 'dv', 'amv', 'mjpeg', 'mjpg', 'roq', 'yuv', 'nut',
  'mp3', 'wav', 'ogg', 'oga', 'mka', 'flac', 'm4a', 'm4r', 'aac', 'adts', 'wma',
  'alac', 'aiff', 'aif', 'ape', 'pcm', 'opus', 'spx', 'amr', 'gsm', 'mid', 'midi',
  'm4b', 'm4p', 'mpc', 'wv', 'dsf', 'dff', 'caf', 'tak', 'tta', 'ra', 'ram', 'au', 'snd', 'voc', 'ac3'
];
const audioFormats = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'aac', 'opus'];
const videoFormats = ['mp4', 'mkv', 'mov', 'webm', 'avi'];
export function SplitByChapterScreen() {
  const {t} = useTranslation('split-by-chapter');
  const {settings} = useAppSettings();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [info, setInfo] = useState<ChapterFileInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [format, setFormat] = useState<ChapterOutputFormat>('original');
  const [status, setStatus] = useState<Status>('ready');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [outputDirectory, setOutputDirectory] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [playingChapter, setPlayingChapter] = useState<number | null>(null);
  const [loadingChapter, setLoadingChapter] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioSourceRef = useRef<HTMLSourceElement>(null);
  const optionsTriggerRef = useRef<HTMLButtonElement>(null);
  const previewRequest = useRef(0);
  const previewRange = useRef<ChapterPreview | null>(null);
  const {registerJob, clearJobs} = useJobProgress();
  const requestId = useRef(0);
  const running = status === 'running';
  const availableFormats = info?.hasVideo ? videoFormats : audioFormats;

  const stopPreview = useCallback(() => {
    previewRequest.current++;
    previewRange.current = null;
    const audio = audioRef.current;
    audio?.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audio?.load();
    setPlayingChapter(null);
    setLoadingChapter(null);
    setPreviewError(null);
    setPreviewTime(0);
  }, []);

  const toggleChapterPreview = async (chapter: ChapterPreview) => {
    const audio = audioRef.current;
    if (!selection || running || !audio) return;
    if (previewRange.current?.index === chapter.index) {
      if (audio.paused) {
        if (audio.currentTime >= chapter.end || audio.currentTime < chapter.start) {
          audio.currentTime = chapter.start;
        }
        try {
          setPreviewError(null);
          await audio.play();
          setPlayingChapter(chapter.index);
        } catch (reason) {
          setPreviewError(t('previewError', {error: String(reason)}));
        }
      } else {
        audio.pause();
      }
      return;
    }

    const request = ++previewRequest.current;
    previewRange.current = null;
    audio.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audio.load();
    setPlayingChapter(null);
    setPreviewError(null);
    setLoadingChapter(chapter.index);
    try {
      const path = await prepareAudioPreview(selection.path);
      if (request !== previewRequest.current) return;
      const source = convertFileSrc(path);
      const sourceElement = audioSourceRef.current;
      if (!sourceElement) throw new Error(t('previewUnsupported'));
      if (sourceElement.src !== source || audio.readyState === 0) {
        await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            audio.removeEventListener('loadedmetadata', onLoaded);
            audio.removeEventListener('error', onError);
          };
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onError = () => {
            cleanup();
            reject(new Error(t('previewUnsupported')));
          };
          audio.addEventListener('loadedmetadata', onLoaded);
          audio.addEventListener('error', onError);
          if (getFileExtension(selection.path) === 'm4b') {
            sourceElement.type = 'audio/mp4';
          } else {
            sourceElement.removeAttribute('type');
          }
          sourceElement.src = source;
          audio.load();
        });
      }
      if (request !== previewRequest.current) return;
      audio.currentTime = chapter.start;
      previewRange.current = chapter;
      await audio.play();
      setPlayingChapter(chapter.index);
    } catch (reason) {
      if (request === previewRequest.current) {
        previewRange.current = null;
        setPlayingChapter(null);
        setPreviewError(t('previewError', {error: String(reason)}));
      }
    } finally {
      if (request === previewRequest.current) setLoadingChapter(null);
    }
  };

  useEffect(() => () => {
    previewRequest.current++;
    const audio = audioRef.current;
    audio?.pause();
    audioSourceRef.current?.removeAttribute('src');
    audioSourceRef.current?.removeAttribute('type');
    audio?.load();
  }, []);

  const applyUpdate = useCallback((update: JobUpdate) => {
    setStatus(update.status);
    setProgress(update.progress);
    setError(update.error ?? null);
    if (update.outputPath) setOutputDirectory(update.outputPath);
  }, []);


  const selectFiles = useCallback((paths: string[]) => {
    setOptionsOpen(false);
    const path = paths[0];
    if (!path || running) {
      if (!path && !running) {
        stopPreview();
        requestId.current++;
        setSelection(null);
        setInfo(null);
        setLoading(false);
        setFormat('original');
        setError(null);
        setOutputDirectory(null);
        setProgress(0);
        setStatus('ready');
      }
      return;
    }
    stopPreview();
    const currentRequest = ++requestId.current;
    setSelection({path, name: getBasename(path)});
    setInfo(null);
    setFormat('original');
    setLoading(true);
    setError(null);
    setOutputDirectory(null);
    setProgress(0);
    setStatus('ready');
    void probeChapters(path).then((result) => {
      if (currentRequest !== requestId.current) return;
      setInfo(result);
      setLoading(false);
    }).catch((reason: unknown) => {
      if (currentRequest !== requestId.current) return;
      const message = String(reason);
      setError(message.toLowerCase().includes('nessun capitolo')
        ? t('noChapters')
        : message);
      setLoading(false);
      setStatus('failed');
    });
  }, [running, stopPreview, t]);

  const split = async () => {
    if (!selection || !info?.chapters.length || running) return;
    stopPreview();
    setStatus('running');
    setProgress(0);
    setError(null);
    setOutputDirectory(null);
    clearJobs();
    try {
      const id = await enqueueSplitByChapter({
        inputPath: selection.path,
        format,
        autoRenameOutputs: settings.general.autoRenameOutputs
      });
      registerJob(id, applyUpdate);
    } catch (reason) {
      setStatus('failed');
      setError(String(reason));
    }
  };

  return <>
    <header className="mb-8">
      <h1 className="text-xl font-bold tracking-tight">{t('splitByChapterTitle')}</h1>
      <p className="text-sm text-zinc-500">{t('description')}</p>
    </header>
    <DropZone
      onFiles={selectFiles}
      allowedExtensions={supportedExtensions}
      title={t('dropTitle')}
      description={t('dropDescription')}
    />

    {selection && <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-zinc-800 text-zinc-400">
          <FontAwesomeIcon icon={faBookOpen}/>
        </div>
        <div className="min-w-0 flex-1">
          <TooltipText as="p" className="truncate text-sm font-medium">{selection.name}</TooltipText>
          <TooltipText as="p" className="truncate text-xs text-zinc-500">{selection.path}</TooltipText>
        </div>
      </div>
    </section>}

    {loading && <p className="mt-5 rounded-lg border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-300" aria-live="polite">{t('loading')}</p>}

    {(running || status === 'completed') && <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4" aria-live="polite">
      <div className="flex justify-between text-sm">
        <span>{running ? t('running') : t('statusCompleted')}</span>
        <span className="text-zinc-400">{progress}%</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
        <div className="h-full rounded-full bg-violet-500 transition-all" style={{width: `${progress}%`}}/>
      </div>
      {outputDirectory && <p className="mt-3 break-all text-xs text-zinc-400">{t('output')}: {outputDirectory}</p>}
    </section>}
    {openError && <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{openError}</p>}
    {error && <p role="alert" className="mt-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}

    {info && <section className="mt-6">
      <div className="space-y-2">
        {info.chapters.map((chapter, index) => <article key={`${chapter.start}-${index}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-800 text-sm text-zinc-400">{index + 1}</span>
          <div className="min-w-0 flex-1"><TooltipText as="p" className="truncate text-sm font-medium">{chapter.title}</TooltipText><p className="text-xs text-zinc-500">{formatDuration(chapter.start)} – {formatDuration(chapter.end)}</p></div>
          <button type="button"
                  aria-label={t(playingChapter === index ? 'pause' : 'play', {name: chapter.title})}
                  title={t(playingChapter === index ? 'pause' : 'play', {name: chapter.title})}
                  disabled={running || loading || loadingChapter === index}
                  onClick={() => void toggleChapterPreview({...chapter, index})}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-violet-300 transition hover:bg-violet-950/60 hover:text-violet-200 disabled:opacity-40">
            <FontAwesomeIcon icon={playingChapter === index ? faPause : faPlay} className="text-xs"/>
          </button>
          <div className="flex w-full items-center gap-2 pl-12 text-[11px] text-zinc-500">
            <input
              type="range"
              min={chapter.start}
              max={chapter.end}
              step={0.1}
              value={previewRange.current?.index === index
                ? Math.min(Math.max(previewTime, chapter.start), chapter.end)
                : chapter.start}
              aria-label={t('seek', {name: chapter.title})} disabled={running || loading}
              onPointerDown={() => {
                if (previewRange.current?.index !== index) void toggleChapterPreview({...chapter, index});
              }}
              onChange={(event) => {
                const time = Number(event.currentTarget.value);
                if (previewRange.current?.index === index && audioRef.current) audioRef.current.currentTime = time;
                setPreviewTime(time);
              }}
              className="audio-progress h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed disabled:opacity-40"
              style={{background: `linear-gradient(to right, #71717a 0%, #71717a ${previewRange.current?.index === index && chapter.end > chapter.start ? ((previewTime - chapter.start) / (chapter.end - chapter.start)) * 100 : 0}%, #09090b ${previewRange.current?.index === index && chapter.end > chapter.start ? ((previewTime - chapter.start) / (chapter.end - chapter.start)) * 100 : 0}%, #09090b 100%)`}}/>
            <span className="shrink-0 tabular-nums">{formatDuration(previewRange.current?.index === index ? Math.max(0, previewTime - chapter.start) : 0)} / {formatDuration(chapter.end - chapter.start)}</span>
          </div>
        </article>)}
      </div>
      {previewError && <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{previewError}</p>}
      <audio
        ref={audioRef}
        preload="metadata"
        className="hidden"
        onTimeUpdate={() => {
          const range = previewRange.current;
          const audio = audioRef.current;
          if (audio) setPreviewTime(audio.currentTime);
          if (range && audio && audio.currentTime >= range.end) {
            audio.pause();
            previewRange.current = null;
            setPlayingChapter(null);
          }
        }}
        onEnded={() => {
          previewRange.current = null;
          setPlayingChapter(null);
        }}
        onPause={() => setPlayingChapter(null)}
      >
        <source ref={audioSourceRef}/>
        <track
          kind="captions"
          src="data:text/vtt;charset=utf-8,WEBVTT"
          srcLang="en"
          label="No captions"
        />
      </audio>
    </section>}
    <StickyActionBar className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm text-zinc-400">
          {selection?.name}
          {info ? <span> · {t('count', {count: info.chapters.length})}</span> : null}
          {loading ? <span> · {t('loading')}</span> : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button ref={optionsTriggerRef} type="button" aria-expanded={optionsOpen} aria-controls="split-chapter-options"
          onClick={() => setOptionsOpen((open) => !open)} disabled={!info || running}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40">
          <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>{t('settings')}
        </button>
        {outputDirectory && <button type="button" onClick={() => { setOpenError(null); void openOutputDirectory(outputDirectory).catch((reason) => setOpenError(String(reason))); }}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800">
          <FontAwesomeIcon icon={faFolderOpen}/>{t('openOutputDirectory')}
        </button>}
        <button type="button" onClick={() => selectFiles([])} disabled={!selection || running}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40">
          <FontAwesomeIcon icon={faTrash} aria-hidden="true"/>{t('clear')}
        </button>
        <button type="button" disabled={!info?.chapters.length || running || loading} onClick={() => void split()}
          className="accent-fill rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40">
          {running ? t('running') : t('action')}
        </button>
      </div>
    </StickyActionBar>
    <AnchoredPopover open={optionsOpen} onClose={() => setOptionsOpen(false)} triggerRef={optionsTriggerRef}
      id="split-chapter-options" labelledBy="split-chapter-options-title">
      <h2 id="split-chapter-options-title" className="mb-4 text-sm font-semibold">{t('settings')}</h2>
      {info && <label className="flex flex-col gap-2 text-sm font-medium">
        <span>{t('format')}</span>
        <select value={format} disabled={running} onChange={(event) => setFormat(event.target.value as ChapterOutputFormat)}
          className="accent-focus w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-zinc-100 disabled:opacity-50">
          <option value="original">{t('original', {format: info.originalFormat.toUpperCase()})}</option>
          {availableFormats.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
        </select>
      </label>}
    </AnchoredPopover>
  </>;
}
