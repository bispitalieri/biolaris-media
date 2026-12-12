import {useCallback, useRef, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faSliders, faTrash} from '@fortawesome/free-solid-svg-icons';
import {convertFileSrc} from '@tauri-apps/api/core';
import {readFile} from '@tauri-apps/plugin-fs';
import {open} from '@tauri-apps/plugin-dialog';
import {useTranslation} from 'react-i18next';
import {DropZone} from '@/components/DropZone';
import {AnchoredPopover} from '@/components/AnchoredPopover';
import {StickyActionBar} from '@/components/StickyActionBar';
import {createAppIcons, type AppIconInput, type AppIconPlatform, type AppIconPlatforms} from '@/lib/appIcon';
import {getBasename, getFileExtension} from '@/lib/fileUtils';

const defaults: AppIconPlatforms = {windows:true, macos:true, ios:true, android:true, web:true};
const supported = new Set(['svg','png','jpg','jpeg','webp']);
const systems: {key: AppIconPlatform; label: string; detail: string}[] = [
  {key:'windows',label:'Windows',detail:'ICO · 16–256 px'},
  {key:'macos',label:'macOS',detail:'iconset · fino a 1024 px'},
  {key:'ios',label:'iOS / Apple',detail:'AppIcon.appiconset · Xcode'},
  {key:'android',label:'Android',detail:'mipmap · Play Store'},
  {key:'web',label:'Web / PWA',detail:'favicon · manifest PNG'},
];
const AppIconScreen = () => {
  const {t} = useTranslation('app-icon');
  const [image, setImage] = useState<AppIconInput | null>(null);
  const [platforms, setPlatforms] = useState(defaults);
  const [outputDirectory, setOutputDirectory] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outputs, setOutputs] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsTriggerRef = useRef<HTMLButtonElement>(null);

  const addFiles = useCallback(async (paths: string[]) => {
    const path = paths[0];
    if (!path) return;
    const ext = getFileExtension(path);
    if (!supported.has(ext)) {
      setError(t('unsupported'));
      return;
    }
    setError('');
    setOutputs([]);
    setBusy(true);
    try {
      const source = await readFile(path);
      const svg = ext === 'svg' ? new TextDecoder().decode(source) : undefined;
      const mimeMap: Record<string, string> = {
        svg: 'image/svg+xml',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
      };

      const mime = mimeMap[ext.toLowerCase()] ?? `image/${ext}`;
      const bitmap = await createImageBitmap(new Blob([source as BlobPart], {type:mime}));
      let {width,height} = bitmap;
      if (svg) {
        // SVGs with only a viewBox are scalable even when they have no intrinsic pixel size.
        const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
        const viewBox = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
        const svgWidth = Number.parseFloat(root.getAttribute('width') || '');
        const svgHeight = Number.parseFloat(root.getAttribute('height') || '');
        if (viewBox?.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) { width = viewBox[2]; height = viewBox[3]; }
        else if (svgWidth > 0 && svgHeight > 0) { width = svgWidth; height = svgHeight; }
      }
      if (width !== height) {
        bitmap.close();
        throw new Error(t('squareError'));
      }
      if (ext !== 'svg' && (width < 512 || height < 512)) {
        bitmap.close();
        throw new Error(t('resolutionError'));
      }
      let bytes: number[];
      if (svg) {
        // Rasterize vector artwork at 2048 px so macOS 2x assets retain ample detail.
        const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = 2048;
        const context = canvas.getContext('2d');
        if (!context) {
          bitmap.close();
          throw new Error(t('rasterError'));
        }
        context.drawImage(bitmap, 0, 0, 2048, 2048); bitmap.close();
        const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(t('rasterError'))), 'image/png'));
        bytes = Array.from(new Uint8Array(await png.arrayBuffer()));
      } else {
        bitmap.close();
        bytes = Array.from(source);
      }
      setImage({path, name:getBasename(path), width, height, svg, bytes});
    } catch (reason) {
      setImage(null);
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }, [t]);

  const chooseOutput = async () => {
    const directory = await open({directory:true, multiple:false, title:t('chooseOutput')});
    if (typeof directory === 'string') setOutputDirectory(directory);
  };

  const generate = async () => {
    if (!image || !outputDirectory || !Object.values(platforms).some(Boolean)) return;
    setBusy(true);
    setError('');
    setOutputs([]);
    try {
      const result = await createAppIcons(image, outputDirectory, platforms);
      setOutputs(result.outputDirectories);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key: AppIconPlatform) => setPlatforms(current => ({...current, [key]:!current[key]}));

  return (
    <section className="space-y-6">
      <header><h1 className="text-3xl font-bold">{t('appIconTitle')}</h1><p className="mt-2 text-zinc-400">{t('description')}</p></header>
      <DropZone onFiles={paths => void addFiles(paths)} imageOnly />
      {busy && <p className="rounded-lg bg-violet-500/10 p-3 text-sm text-violet-200">{t('processing')}</p>}
      {image ? <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 text-center text-sm">
        <div>
          <p className="break-all font-medium">{image.name}</p>
          <p className="mt-1 text-zinc-400">{image.svg ? t('vector') : `${image.width} × ${image.height} px`}</p>
          {!image.svg && (image.width < 1024 || image.height < 1024) && <p className="mt-2 text-amber-300">{t('idealWarning')}</p>}
        </div>
        <div className="mx-auto mt-5 flex aspect-video w-full max-w-2xl items-center justify-center overflow-hidden rounded-lg border border-zinc-700 bg-[linear-gradient(45deg,#27272a_25%,transparent_25%),linear-gradient(-45deg,#27272a_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#27272a_75%),linear-gradient(-45deg,transparent_75%,#27272a_75%)] bg-size-[24px_24px] bg-position-[0_0,0_12px,12px_-12px,-12px_0] p-2">
          <img
            src={convertFileSrc(image.path)}
            alt={image.name}
            draggable={false}
            className="h-full w-full object-contain"
          />
        </div>
      </div> : <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-zinc-800 text-sm text-zinc-500">
        {t('removeBackgroundEmptyPreview')}
      </div>}
      {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
      {outputs.length > 0 && <div role="status" className="rounded-xl border border-emerald-900 bg-emerald-950/30 p-4"><p className="mb-2 font-medium text-emerald-200">{t('complete')}</p>{outputs.map(path => <p key={path} className="break-all text-xs text-zinc-300">{path}</p>)}</div>}
      <StickyActionBar className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-zinc-400">
            {image && <>{image.name} · {image.svg ? t('vector') : `${image.width} × ${image.height} px`}<span aria-hidden="true"> · </span></>}
            {t('platforms')}: {systems.filter((system) => platforms[system.key]).length}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            ref={optionsTriggerRef}
            type="button"
            aria-expanded={optionsOpen}
            aria-controls="app-icon-options"
            onClick={() => setOptionsOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            <FontAwesomeIcon icon={faSliders} aria-hidden="true"/>{t('settings')}
          </button>
          <button
            type="button"
            onClick={() => void chooseOutput()}
            className="max-w-56 truncate rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            {outputDirectory || t('chooseOutput')}
          </button>
          <button
            type="button"
            onClick={() => {
              setImage(null);
              setOutputs([]);
              setError('');
            }}
            disabled={!image || busy}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FontAwesomeIcon icon={faTrash} aria-hidden="true"/>{t('clear')}
          </button>
          <button
            type="button"
            disabled={!image || !outputDirectory || busy || !Object.values(platforms).some(Boolean)}
            onClick={() => void generate()}
            className="accent-fill rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? t('processing') : t('create')}
          </button>
        </div>
      </StickyActionBar>
      <AnchoredPopover open={optionsOpen} onClose={() => setOptionsOpen(false)} triggerRef={optionsTriggerRef} id="app-icon-options" labelledBy="app-icon-options-title">
        <h2 id="app-icon-options-title" className="mb-4 text-sm font-semibold">{t('platforms')}</h2>
        <div className="space-y-2">
          {systems.map((system) => <label key={system.key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <input type="checkbox" checked={platforms[system.key]} onChange={() => toggle(system.key)} className="mt-1 accent-violet-500" style={{accentColor: 'var(--accent-color)'}}/>
            <span className="block text-sm font-medium">{system.label}</span><span className="text-xs text-zinc-400">{system.detail}</span>
          </label>)}
        </div>
      </AnchoredPopover>
    </section>
  );
}

export default AppIconScreen;