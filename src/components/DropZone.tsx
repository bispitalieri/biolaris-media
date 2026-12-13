import React, {useEffect, useState} from 'react';
import {getCurrentWebview} from '@tauri-apps/api/webview';
import {open} from '@tauri-apps/plugin-dialog'
import {useTranslation} from 'react-i18next';
import {getFileExtension} from '@/lib/fileUtils';

type Props = {
  onFiles: (paths: string[]) => void;
  imageOnly?: boolean;
  videoOnly?: boolean;
  audioOnly?: boolean;
  multiple?: boolean;
  allowedExtensions?: string[];
  title?: string;
  description?: string;
};

type CommonTranslationKey = keyof typeof import('../locales/en/common.json');

const imageExtensions = [
  'jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp', 'svg'
];
const imageExtensionSet = new Set(imageExtensions);
const videoExtensions = ['mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'f4v', 'vob', 'ogv', 'ogm', 'qt', 'm4v', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm2t', 'asf', 'rm', 'rmvb', 'divx', 'xvid', 'dv', 'amv', 'mjpeg', 'mjpg', 'roq', 'yuv', 'nut'];
const videoExtensionSet = new Set(videoExtensions);
const audioExtensions = ['mp3', 'wav', 'ogg', 'oga', 'mka', 'flac', 'm4a', 'm4r', 'aac', 'adts', 'wma', 'alac', 'aiff', 'aif', 'ape', 'pcm', 'opus', 'spx', 'amr', 'gsm', 'mid', 'midi', 'm4b', 'm4p', 'mpc', 'wv', 'dsf', 'dff', 'caf', 'tak', 'tta', 'ra', 'ram', 'au', 'snd', 'voc', 'ac3'];
const audioExtensionSet = new Set(audioExtensions);

function pathsForDrop(paths: string[], imageOnly: boolean, videoOnly: boolean, audioOnly: boolean, multiple: boolean, allowedExtensions?: string[]) {
  const allowedSet = allowedExtensions ? new Set(allowedExtensions.map(e => e.toLowerCase())) : null;
  const filteredPaths = paths.filter((path) => {
    const extension = getFileExtension(path);
    if (allowedSet) return allowedSet.has(extension);
    if (imageOnly) return imageExtensionSet.has(extension);
    if (videoOnly) return videoExtensionSet.has(extension);
    if (audioOnly) return audioExtensionSet.has(extension);
    return true;
  });
  return multiple ? filteredPaths : filteredPaths.slice(0, 1);
}

/** Uses Tauri's native file-drop event, which supplies real local filesystem paths. */
export function DropZone({onFiles, imageOnly = false, videoOnly = false, audioOnly = false, multiple = false, allowedExtensions, title, description}: Readonly<Props>) {
  const [hovering, setHovering] = useState(false);
  const {t} = useTranslation('common');

  const handleFileSelect = async () => {
    try {
      let ext = [
        // === IMAGES & PHOTOS ===
        'jpg', 'jpeg', 'png', 'webp', 'webp2', 'heic', 'heif', 'avif', 'jxl', 'bpg', 'gif', 'bmp', 'tiff', 'tif', 'svg',
        'ico', 'icns', 'jfif', 'pjpeg', 'pjpg', 'ape', 'psd', 'ai', 'xcf', 'tga', 'dds', 'hdr', 'exr', 'wmf', 'emf', 'eps',
        'pcx', 'dcx', 'pbm', 'pgm', 'ppm', 'pnm', 'pdf',
        // RAW formats (Photography)
        'cr2', 'cr3', 'nef', 'arw', 'sr2', 'dng', 'rw2', 'orf', 'pef', 'raf', 'mrw', 'x3f', 'erf', '3fr', 'fff',

        // === VIDEO & ANIMATIONS ===
        'mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'f4v', 'vob', 'ogv', 'ogm', 'qt',
        'm4v', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm2t', 'asf', 'rm', 'rmvb', 'divx', 'xvid', 'dv',
        'amv', 'mjpeg', 'mjpg', 'roq', 'yuv', 'nut',

        // === AUDIO ===
        'mp3', 'wav', 'ogg', 'oga', 'mka', 'flac', 'm4a', 'm4r', 'aac', 'adts', 'wma', 'alac', 'aiff', 'aif', 'ape',
        'pcm', 'opus', 'spx', 'amr', 'gsm', 'mid', 'midi', 'm4b', 'm4p', 'mpc', 'wv', 'dsf', 'dff', 'caf', 'tak', 'tta',
        'ra', 'ram', 'au', 'snd', 'voc'
      ];
      if (audioOnly) ext = audioExtensions;
      if (videoOnly) ext = videoExtensions;
      if (imageOnly) ext = imageExtensions;
      if (allowedExtensions) ext = allowedExtensions;

      let filterName: CommonTranslationKey = 'mediaAndDocuments';
      if (audioOnly) filterName = 'audio';
      if (videoOnly) filterName = 'videos';
      if (imageOnly) filterName = 'images';

      const selected = await open({
        multiple: allowedExtensions || imageOnly || videoOnly || audioOnly ? multiple : true,
        filters: [{
          name: title || t(filterName),
          extensions: ext
        }]
      });
      if (!selected) return;

      const paths: string[] = typeof selected === 'string' ? [selected] : selected;

      onFiles(pathsForDrop(paths, imageOnly, videoOnly, audioOnly, multiple, allowedExtensions));
    } catch {
      // File dialog was cancelled or failed — no action needed.
    }
  };

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let alive = true;
    let acceptedPaths: string[] = [];

    getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === 'enter') {
        acceptedPaths = pathsForDrop(event.payload.paths, imageOnly, videoOnly, audioOnly, multiple, allowedExtensions);
        setHovering(acceptedPaths.length > 0);
      }
      if (event.payload.type === 'over') setHovering(acceptedPaths.length > 0);
      if (event.payload.type === 'leave') {
        acceptedPaths = [];
        setHovering(false);
      }
      if (event.payload.type === 'drop') {
        const droppedPaths = pathsForDrop(event.payload.paths, imageOnly, videoOnly, audioOnly, multiple, allowedExtensions);
        acceptedPaths = [];
        setHovering(false);
        if (droppedPaths.length) onFiles(droppedPaths);
      }
    })
      .then((fn) => { if (alive) unlisten = fn; else fn(); })
      .catch(() => {
        // Drag-and-drop listener failed — drop zone won't work, but app continues.
      });

    return () => {
      alive = false;
      unlisten?.();
    };
  }, [imageOnly, videoOnly, audioOnly, multiple, allowedExtensions, onFiles]);

  let dropTitleKey: CommonTranslationKey = 'dropTitle';
  let dropDescriptionKey: CommonTranslationKey = 'dropDescription';
  if (audioOnly) {
    dropTitleKey = 'audioDropTitle';
    dropDescriptionKey = 'audioDropDescription';
  }
  if (videoOnly) {
    dropTitleKey = 'videosDropTitle';
    dropDescriptionKey = 'videosDropDescription';
  }
  if (imageOnly) {
    if (multiple) {
      dropTitleKey = 'imagesDropTitle';
      dropDescriptionKey = 'imagesDropDescription';
    } else {
      dropTitleKey = 'imageDropTitle';
      dropDescriptionKey = 'imageDropDescription';
    }
  }

  return (
    <section
      className={`rounded-2xl border border-dashed p-3 text-center transition ${hovering ? 'border-violet-400 bg-violet-500/10' : 'border-zinc-700 bg-zinc-900/50'}`}>
      <button
        type="button"
        aria-label={title ?? t(dropTitleKey)}
        onClick={handleFileSelect}
        className="mx-auto mb-3 grid h-12 w-12 cursor-pointer place-items-center rounded-xl bg-zinc-800 text-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
      >＋</button>
      <h2 className="text-lg font-medium">{title ?? t(dropTitleKey)}</h2>
      <p className="mt-1 text-sm text-zinc-400">{description ?? t(dropDescriptionKey)}</p>
    </section>
  );
}
