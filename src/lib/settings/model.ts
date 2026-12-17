import type {MergeAudioFormat, OutputFormat} from '../media';

export type ThemePreference = 'system' | 'light' | 'dark';
export type UpdateCheckInterval = '5m' | 'daily' | 'weekly';
export type MediaCategory = 'images' | 'audio' | 'videos' | 'pdf';
export const DEFAULT_ACCENT_COLOR = '#0a84ff';

export type AppSettings = {
  general: {
    language: string;
    theme: ThemePreference;
    accentColor: string;
    launchAtStartup: boolean;
    autoRenameOutputs: boolean;
    desktopNotifications: boolean;
    automaticUpdates: boolean;
    updateCheckInterval: UpdateCheckInterval;
  };
  media: Record<MediaCategory, {
    defaultFormat: OutputFormat;
    qualityByFormat: Partial<Record<OutputFormat, number>>;
  }>;
  mergeAudio: {
    format: MergeAudioFormat;
    addChapterMarkers: boolean;
  };
};

export const MEDIA_FORMATS: Record<MediaCategory, OutputFormat[]> = {
  images: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif', 'jxl', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'tga', 'dds', 'hdr', 'exr', 'pcx', 'pbm', 'pgm', 'ppm', 'pnm'],
  audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus'],
  videos: ['mp4', 'webm', 'mkv', 'avi', 'mov', 'gif'],
  pdf: ['jpg', 'png', 'webp'],
};

export const initialSettings: AppSettings = {
  general: {
    language: 'system',
    theme: 'system',
    accentColor: DEFAULT_ACCENT_COLOR,
    launchAtStartup: false,
    autoRenameOutputs: true,
    desktopNotifications: true,
    automaticUpdates: true,
    updateCheckInterval: 'daily',
  },
  media: {
    images: {
      defaultFormat: 'jpg',
      qualityByFormat: {jpg: 85, jpeg: 85, png: 90, webp: 85, avif: 80, heic: 85, heif: 85, jxl: 85, gif: 85, bmp: 90, tiff: 90, tif: 90, ico: 90, tga: 90, dds: 90, hdr: 90, exr: 90, pcx: 90, pbm: 90, pgm: 90, ppm: 90, pnm: 90},
    },
    audio: {
      defaultFormat: 'mp3',
      qualityByFormat: {mp3: 80, wav: 90, flac: 90, ogg: 80, m4a: 80, aac: 80, opus: 80},
    },
    videos: {
      defaultFormat: 'mp4',
      qualityByFormat: {mp4: 80, webm: 80, mkv: 80, avi: 75, mov: 80, gif: 70},
    },
    pdf: {
      defaultFormat: 'png',
      qualityByFormat: {jpg: 85, png: 90, webp: 85},
    },
  },
  mergeAudio: {
    format: 'first',
    addChapterMarkers: false,
  },
};

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
}