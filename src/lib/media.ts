import {invoke} from '@tauri-apps/api/core';
import {listen, type UnlistenFn} from '@tauri-apps/api/event';
import {APP_JOB_PROGRESS_EVENT, notifySystem, registerJobNotificationTarget} from './notifications';
import {getFileExtension} from './fileUtils';

export type OutputFormat =
  | 'mp4' | 'webm' | 'mkv' | 'avi' | 'mov' | 'gif'
  | 'mp3' | 'wav' | 'flac' | 'ogg' | 'm4a' | 'aac' | 'opus'
  | 'jpg' | 'jpeg' | 'png' | 'webp' | 'avif' | 'heic' | 'heif' | 'jxl' | 'tga' | 'dds' | 'hdr' | 'exr' | 'pcx' | 'pbm' | 'pgm' | 'ppm' | 'pnm' | 'bmp' | 'tiff' | 'tif' | 'ico'
  | 'pdf';

export type FileType = 'image' | 'audio' | 'video' | 'pdf' | 'raw' | 'unknown';

export type CompressionQuality = 30 | 40 | 50 | 60 | 70;

export const FORMATS_BY_FILE_TYPE: Record<FileType, OutputFormat[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif', 'jxl', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'tga', 'dds', 'hdr', 'exr', 'pcx', 'pbm', 'pgm', 'ppm', 'pnm'],
  raw: ['jpg', 'png', 'webp', 'avif', 'heic', 'heif', 'tiff', 'tif'],
  audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus'],
  video: ['mp4', 'webm', 'mkv', 'avi', 'mov', 'gif'],
  pdf: ['jpg', 'png', 'webp'],
  unknown: []
};

const IMAGE_EXTS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'webp2', 'heic', 'heif', 'avif', 'jxl', 'bpg', 'gif', 'bmp', 'tiff', 'tif', 'svg',
  'ico', 'icns', 'jfif', 'pjpeg', 'pjpg', 'psd', 'ai', 'xcf', 'tga', 'dds', 'hdr', 'exr', 'wmf', 'emf', 'eps',
  'pcx', 'dcx', 'pbm', 'pgm', 'ppm', 'pnm'
]);
const RAW_EXTS = new Set(['cr2', 'cr3', 'nef', 'arw', 'sr2', 'dng', 'rw2', 'orf', 'pef', 'raf', 'mrw', 'x3f', 'erf', '3fr', 'fff']);
const VIDEO_EXTS = new Set([
  'mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv', 'f4v', 'vob', 'ogv', 'ogm', 'qt',
  'm4v', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm2t', 'asf', 'rm', 'rmvb', 'divx', 'xvid', 'dv',
  'amv', 'mjpeg', 'mjpg', 'roq', 'yuv', 'nut'
]);
const AUDIO_EXTS = new Set([
  'mp3', 'wav', 'ogg', 'oga', 'mka', 'flac', 'm4a', 'm4r', 'aac', 'adts', 'wma', 'alac', 'aiff', 'aif', 'ape',
  'pcm', 'opus', 'spx', 'amr', 'gsm', 'mid', 'midi', 'm4b', 'm4p', 'mpc', 'wv', 'dsf', 'dff', 'caf', 'tak', 'tta',
  'ra', 'ram', 'au', 'snd', 'voc'
]);
const PDF_EXTS = new Set(['pdf']);

export const detectFileType = (filename: string): FileType => {
  const ext = getFileExtension(filename);
  if (RAW_EXTS.has(ext)) return 'raw';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (PDF_EXTS.has(ext)) return 'pdf';
  return 'unknown';
};

export const getDefaultFormat = (fileType: FileType): OutputFormat => {
  switch (fileType) {
    case 'image': case 'raw': return 'jpg';
    case 'audio': return 'mp3';
    case 'video': return 'mp4';
    case 'pdf': return 'png';
    default: return 'jpg';
  }
};

export type ConversionRequest = {
  inputPath: string;
  outputPath: string;
  format: OutputFormat;
  quality: number;
  preserveMetadata: boolean;
  autoRenameOutputs: boolean;
};

export type CompressionRequest = {
  inputPath: string;
  outputPath: string;
  quality: CompressionQuality;
  preserveMetadata: boolean;
  autoRenameOutputs: boolean;
};

export type CropRequest = {
  inputPath: string;
  outputPath: string;
  x: number;
  y: number;
  width: number;
  height: number;
  autoRenameOutputs: boolean;
};

export type SaveBackgroundPngRequest = {
  outputPath: string;
  pngBase64: string;
  autoRenameOutputs: boolean;
};

export type SlideshowResolution = '720p' | '1080p' | '4k' | 'match-image';

export type SlideshowRequest = {
  filePaths: string[];
  outputName: string;
  resolution: SlideshowResolution;
  secondsPerSlide: number;
  autoRenameOutputs: boolean;
};

export type SlideshowFileInfo = {
  path: string;
  sizeBytes: number;
};

export const getSlideshowFileInfo = (paths: string[]) =>
  invoke<SlideshowFileInfo[]>('get_slideshow_file_info', {paths});

export type CombineVideosRequest = {
  videoPaths: string[];
  outputName: string;
  format: 'mp4' | 'webm' | 'mkv' | 'avi' | 'mov';
  autoRenameOutputs: boolean;
};

export type MergeAudioFormat = 'first' | 'mp3' | 'm4a' | 'm4b' | 'aac' | 'wav' | 'aiff' | 'flac' | 'ogg' | 'opus' | 'ac3';

export type MergeAudioRequest = {
  audioPaths: string[];
  outputName: string;
  format: Exclude<MergeAudioFormat, 'first'>;
  addChapterMarkers: boolean;
  autoRenameOutputs: boolean;
};

export type PdfFileInfo = {
  pageCount: number | null;
  sizeBytes: number;
  locked: boolean;
};

export const probePdfFile = (path: string) => invoke<PdfFileInfo>('probe_pdf_file', {path});

export const enqueueCombinePdfs = (pdfPaths: string[]) =>
  invoke<string>('enqueue_combine_pdfs', {request: {pdfPaths}});

export const enqueueSplitPdfs = (pdfPaths: string[], pageRanges: string) =>
  invoke<string>('enqueue_split_pdfs', {request: {pdfPaths, pageRanges}});

export type PdfPagePreview = {pageNumber: number; dataUrl: string};
export const renderPdfPages = (path: string) =>
  invoke<PdfPagePreview[]>('render_pdf_pages', {path});
export const renderPdfPage = (path: string, pageNumber: number) =>
  invoke<string>('render_pdf_page', {path, pageNumber});
export const organizePdfPages = (pdfPath: string, pageNumbers: number[]) =>
  invoke<string>('organize_pdf_pages', {request: {pdfPath, pageNumbers}});

export type ImagesToPdfPageSize = 'fit-to-image' | 'a4' | 'letter' | 'custom';
export type ImageToPdfPreview = {dataUrl: string; width: number; height: number};
export const previewImageForPdf = (path: string) =>
  invoke<ImageToPdfPreview>('preview_image_for_pdf', {path});
export const enqueueImagesToPdf = (request: {
  imagePaths: string[];
  pageSize: ImagesToPdfPageSize;
  customWidthMm: number;
  customHeightMm: number;
  quality: number;
  password: string | null;
  autoRenameOutputs: boolean;
}) => invoke<string>('enqueue_images_to_pdf', {request});

export type Chapter = {title: string; start: number; end: number};
export type ChapterFileInfo = {
  chapters: Chapter[];
  hasAudio: boolean;
  hasVideo: boolean;
  originalFormat: string;
};
export type ChapterOutputFormat = 'original' | 'mp3' | 'm4a' | 'wav' | 'flac' | 'ogg' | 'aac' | 'opus'
  | 'mp4' | 'mkv' | 'mov' | 'webm' | 'avi';
export type SplitByChapterRequest = {
  inputPath: string;
  format: ChapterOutputFormat;
  autoRenameOutputs: boolean;
};

export type AudioFileInfo = {
  codecName: string;
  sampleRate: number;
  channels: number;
  duration: number;
};

export type VideoDownloadRequest = { urls: string[]; outputDirectory: string | null };

export type VectorizeStyle = 'logo' | 'photo' | 'bw';

export type VectorizeRequest = {
  inputPath: string;
  outputPath: string;
  style: VectorizeStyle;
  autoRenameOutputs: boolean;
};

export type JobUpdate = {
  id: string;
  status: 'running' | 'completed' | 'failed';
  progress: number;
  outputPath: string | null;
  error: string | null;
};

export const enqueueConversion = (request: ConversionRequest) => invoke<string>('enqueue_conversion', {request});

export const enqueueCompression = (request: CompressionRequest) => invoke<string>('enqueue_compression', {request});

export const enqueueCrop = (request: CropRequest) => invoke<string>('enqueue_crop', {request});

export const enqueueVectorize = (request: VectorizeRequest) => invoke<string>('enqueue_vectorize', {request});

export const saveBackgroundRemovedPng = (request: SaveBackgroundPngRequest) =>
  invoke<string>('save_background_removed_png', {request});

export const enqueueSlideshow = (request: SlideshowRequest) => invoke<string>('enqueue_slideshow', {request});

export const enqueueCombineVideos = (request: CombineVideosRequest) => invoke<string>('enqueue_combine_videos', {request});

export const probeAudioFile = (path: string) => invoke<AudioFileInfo>('probe_audio_file', {path});

export const prepareAudioPreview = (path: string) => invoke<string>('prepare_audio_preview', {path});

export const enqueueMergeAudio = (request: MergeAudioRequest) => invoke<string>('enqueue_merge_audio', {request});

export const probeChapters = (path: string) => invoke<ChapterFileInfo>('probe_chapters', {path});

export const enqueueSplitByChapter = (request: SplitByChapterRequest) =>
  invoke<string>('enqueue_split_by_chapter', {request});

export const enqueueVideoDownload = (request: VideoDownloadRequest) => invoke<string>('enqueue_video_download', {request});

export const openOutputFile = (path: string) => invoke<void>('open_output_file', {path});

export const openOutputDirectory = (path: string) => invoke<void>('open_output_directory', {path});

export const showInFinder = (path: string) => invoke<void>('show_in_finder', {path});

export const getParallelism = () => invoke<number>('available_parallelism');

export const subscribeToProgress = (callback: (update: JobUpdate) => void): Promise<UnlistenFn> =>
  listen<JobUpdate>('conversion-progress', ({payload}) => {
    registerJobNotificationTarget(payload.id, {route: window.location.pathname});
    window.dispatchEvent(new CustomEvent<JobUpdate>(APP_JOB_PROGRESS_EVENT, {detail: payload}));
    if (payload.status === 'completed') {
      void notifySystem('success', undefined, payload.id);
    } else if (payload.status === 'failed') {
      void notifySystem('error', payload.error || undefined, payload.id);
    }
    callback(payload);
  });
