import {useCallback, useEffect, useState} from 'react';
import {readFile} from '@tauri-apps/plugin-fs';
import {useTranslation} from 'react-i18next';
import {useAppSettings} from '../lib/settings';
import {DropZone} from '../components/DropZone';
import {ActionBar} from '../components/ActionBar';
import {detectFileType, openOutputDirectory, openOutputFile, saveBackgroundRemovedPng} from '../lib/media';
import {notifySystem} from '../lib/notifications';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import wasmFactoryUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

type SourceImage = {path: string; name: string; url: string; width: number; height: number};
type Status = 'ready' | 'loading-model' | 'processing' | 'saving' | 'completed' | 'failed';
type ProgressInfo = {status?: string; progress?: number; file?: string; name?: string};

const modelId = 'studioludens/birefnet-lite-512';
const modelRevision = '962e67969ec6acec9c19fab76acee4f5e22e990c';
let segmenterPromise: ReturnType<typeof createSegmenter> | null = null;
const supported = new Set(['jpg', 'jpeg', 'png', 'webp']);
const extension = (path: string) => path.match(/\.([^./\\]+)$/)?.[1]?.toLowerCase() || '';
const basename = (path: string) => path.split(/[\\/]/).pop() || path;
const outputFor = (path: string) => `${path.replace(/\.[^./\\]*$/, '')}-no-background.png`;
const mimeFor = (ext: string) => ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;

async function checkNetwork(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    await fetch('https://huggingface.co', {method: 'HEAD', signal: controller.signal});
    clearTimeout(timeout);
    return true;
  } catch {
    return false;
  }
}

async function checkModelCache(): Promise<boolean> {
  try {
    const {env} = await import('@huggingface/transformers');
    const cache = env.cacheDir;
    // Check if the model folder exists in the cache via a simple probe
    const response = await fetch(`${cache}/${modelId}/refs/${modelRevision}/revision`, {
      method: 'HEAD',
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function createSegmenter(onProgress: (progress: ProgressInfo) => void) {
  const {pipeline, env} = await import('@huggingface/transformers');
  env.allowRemoteModels = true;
  env.useBrowserCache = true;
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error('onnxRuntimeUnavailable');
  wasm.wasmPaths = {wasm: wasmUrl, mjs: wasmFactoryUrl};
  return pipeline('background-removal', modelId, {
    revision: modelRevision,
    device: 'wasm',
    dtype: 'fp32',
    progress_callback: (progress) => onProgress(progress as ProgressInfo),
  });
}

async function createSegmenterWithRetry(onProgress: (progress: ProgressInfo) => void) {
  const maxRetries = 3;
  const baseDelay = 2000; // 2 seconds
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await createSegmenter(onProgress);
    } catch (err) {
      lastError = err as Error;
      const message = String(err).toLowerCase();
      // Only retry on network-related errors, not on fatal errors
      const isRetryable = message.includes('fetch') ||
        message.includes('network') ||
        message.includes('timeout') ||
        message.includes('aborted') ||
        message.includes('failed to fetch');

      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }

      // Exponential backoff: 2s, 4s, 8s with jitter
      const jitter = Math.random() * 1000;
      const delay = baseDelay * Math.pow(2, attempt - 1) + jitter;
      onProgress({status: `retrying`, progress: 0, name: `Retry ${attempt}/${maxRetries}`});
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
}

async function runBackgroundRemoval(
  source: Blob,
  onProgress: (progress: ProgressInfo) => void,
  onReady: () => void,
) {
  segmenterPromise ??= createSegmenterWithRetry(onProgress);
  const segmenter = await segmenterPromise;
  onReady();
  return segmenter(source);
}

function encodeBase64(bytes: Uint8Array) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function RemoveBackgroundScreen() {
  const {t} = useTranslation('remove-background');
  const {settings} = useAppSettings();
  const [image, setImage] = useState<SourceImage | null>(null);
  const [resultUrl, setResultUrl] = useState('');
  const [status, setStatus] = useState<Status>('ready');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [openError, setOpenError] = useState('');
  const [outputPath, setOutputPath] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = status === 'loading-model' || status === 'processing' || status === 'saving';

  useEffect(() => {
    if (!image?.url) return;
    return () => URL.revokeObjectURL(image.url);
  }, [image?.url]);
  useEffect(() => {
    if (!resultUrl) return;
    return () => URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  const loadImage = useCallback(async (path: string) => {
    setLoading(true); setError(''); setOpenError(''); setOutputPath(''); setResultUrl(''); setStatus('ready'); setProgress(0);
    try {
      const ext = extension(path);
      if (detectFileType(path) !== 'image' || !supported.has(ext)) {
        setError(t('removeBackgroundUnsupported'));
        return;
      }
      const bytes = await readFile(path);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], {type:mimeFor(ext)}));
      setImage({path, name:basename(path), url, width:0, height:0});
    } catch (reason) { setError(t('cropPreviewError', {error:String(reason)})); }
    finally { setLoading(false); }
  }, [t]);

  const addFiles = useCallback(async (paths: string[]) => {
    if (busy || loading) return;
    const path = paths[0];
    if (!path) return;
    if (detectFileType(path) !== 'image' || !supported.has(extension(path))) { setError(t('removeBackgroundUnsupported')); return; }
    await loadImage(path);
  }, [busy, loadImage, loading, t]);

  const removeBackground = async () => {
    if (!image) return;
    setStatus('loading-model'); setProgress(0); setError(''); setOpenError(''); setOutputPath(''); setResultUrl('');
    try {
      // Check network connectivity before attempting to download the model
      const hasNetwork = await checkNetwork();
      const hasCache = await checkModelCache();
      if (!hasNetwork && !hasCache) {
        throw new Error(t('removeBackgroundNoNetwork'));
      }
      const updateLoadProgress = (info: ProgressInfo) => {
        if (typeof info.progress === 'number') setProgress(Math.max(0, Math.min(99, Math.round(info.progress))));
      };
      const source = await fetch(image.url).then(response => {
        if (!response.ok) throw new Error(t('removeBackgroundReadError'));
        return response.blob();
      });
      const output = await runBackgroundRemoval(source, updateLoadProgress, () => {
        setStatus('processing');
        setProgress(0);
      });
      if (output.width !== image.width || output.height !== image.height) {
        throw new Error(t('removeBackgroundDimensionError'));
      }
      setProgress(95);
      const png = await output.toBlob('image/png');
      const preview = URL.createObjectURL(png);
      setResultUrl(preview);
      setStatus('saving');
      const pngBase64 = encodeBase64(new Uint8Array(await png.arrayBuffer()));
      const savedPath = await saveBackgroundRemovedPng({
        outputPath:outputFor(image.path),
        pngBase64,
        autoRenameOutputs:settings.general.autoRenameOutputs,
      });
      setOutputPath(savedPath); setStatus('completed'); setProgress(100);
      void notifySystem('success', t('removeBackgroundSaved'));
    } catch (reason) {
      const message = String(reason);
      segmenterPromise = null;
      setStatus('failed');
      // Provide user-friendly error messages for known failure modes
      if (message === 'onnxRuntimeUnavailable') {
        setError(t('removeBackgroundOnnxUnavailable'));
      } else if (message.includes('fetch') || message.includes('network') || message.includes('Failed to fetch')) {
        setError(t('removeBackgroundNetworkError'));
      } else {
        setError(message);
      }
      void notifySystem('error', message);
    }
  };

  const openSavedFile = async () => {
    if (!outputPath) return;
    setOpenError('');
    try { await openOutputFile(outputPath); }
    catch (reason) { setOpenError(t('removeBackgroundOpenOutputError', {error:String(reason)})); }
  };

  const openSavedDirectory = async () => {
    if (!outputPath) return;
    setOpenError('');
    try { await openOutputDirectory(outputPath); }
    catch (reason) { setOpenError(t('removeBackgroundOpenOutputError', {error:String(reason)})); }
  };

  const currentPreview = resultUrl || image?.url;

  return <section className="space-y-6">
    <header>
      <h1 className="text-3xl font-bold">{t('removeBackgroundTitle')}</h1>
      <p className="mt-2 text-zinc-400">{t('removeBackgroundDescription')}</p>
      <p className="mt-2 text-xs text-zinc-500">{t('removeBackgroundModelNote')}</p>
    </header>
    <DropZone onFiles={paths => void addFiles(paths)} imageOnly />
    {loading && <p className="text-sm text-zinc-400">{t('cropLoading')}</p>}
    {busy && <div role="status" aria-live="polite" className="rounded-lg border border-violet-900/60 bg-violet-950/30 p-3 text-sm text-violet-200">
      <div className="flex justify-between gap-3"><span>{t(status === 'loading-model' ? 'removeBackgroundLoadingModel' : status === 'processing' ? 'removeBackgroundProcessing' : 'removeBackgroundSaving')}</span><span>{progress}%</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full bg-violet-500 transition-all" style={{width:`${Math.max(progress, status === 'processing' ? 5 : 0)}%`}}/></div>
    </div>}
    {error && <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</p>}
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5">
      {image && currentPreview ? <>
      <div className="mb-4"><h2 className="font-medium">{image.name}</h2><p className="mt-1 text-xs text-zinc-500">{image.width > 0 ? `${image.width} × ${image.height} px · PNG` : image.path}</p></div>
      <div className="flex min-h-56 items-center justify-center overflow-auto rounded-xl bg-[linear-gradient(45deg,#27272a_25%,transparent_25%),linear-gradient(-45deg,#27272a_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#27272a_75%),linear-gradient(-45deg,transparent_75%,#27272a_75%)] bg-[length:24px_24px] bg-[position:0_0,0_12px,12px_-12px,-12px_0] p-3">
        <img src={currentPreview} alt={image.name} draggable={false}
          onLoad={event => { const element = event.currentTarget; setImage(current => current?.path === image.path ? {...current,width:element.naturalWidth,height:element.naturalHeight} : current); }}
          onError={() => setError(t('cropImageDecodeError'))} className="block max-h-[55vh] max-w-full rounded-lg object-contain" />
      </div>
      <ActionBar className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">{resultUrl ? t('removeBackgroundPreview') : t('removeBackgroundHint')}</p>
        {status !== 'completed' && <button type="button" onClick={() => void removeBackground()} disabled={busy || loading || image.width === 0}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? t(status === 'loading-model' ? 'removeBackgroundLoadingModel' : status === 'processing' ? 'removeBackgroundProcessing' : 'removeBackgroundSaving') : t('removeBackgroundAction')}
        </button>}
      </ActionBar>
      </> : <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-zinc-800 text-sm text-zinc-500">
        {t('removeBackgroundEmptyPreview')}
      </div>}
      {status === 'completed' && outputPath && <>
        <p className="mt-4 break-all rounded-lg border border-emerald-900/50 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300">{t('removeBackgroundSaved')}: {outputPath}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => void openSavedFile()} className="rounded-lg border border-emerald-800/70 px-4 py-2 text-sm text-emerald-200 hover:bg-emerald-950/50">{t('removeBackgroundOpenOutputFile')}</button>
          <button type="button" onClick={() => void openSavedDirectory()} className="rounded-lg border border-emerald-800/70 px-4 py-2 text-sm text-emerald-200 hover:bg-emerald-950/50">{t('removeBackgroundOpenOutputDirectory')}</button>
        </div>
        {openError && <p role="alert" className="mt-2 text-sm text-red-400">{openError}</p>}
      </>}
    </div>
  </section>;
}
