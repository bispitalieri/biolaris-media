import type {OutputFormat, MergeAudioFormat} from '../media';
import {DEFAULT_ACCENT_COLOR, initialSettings, isHexColor, MEDIA_FORMATS, type AppSettings, type MediaCategory} from './model';

export const STORAGE_KEY = 'biolaris-settings';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validQualityMap(value: unknown, defaults: Partial<Record<OutputFormat, number>>) {
  if (!isRecord(value)) return defaults;
  const result = {...defaults};
  for (const [format, quality] of Object.entries(value)) {
    if (typeof quality === 'number' && Number.isFinite(quality)) {
      result[format as OutputFormat] = Math.max(1, Math.min(100, Math.round(quality)));
    }
  }
  return result;
}

export function loadAppSettings(): AppSettings {
  let saved: unknown;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    saved = raw ? JSON.parse(raw) : undefined;
  } catch {
    saved = undefined;
  }

  const source = isRecord(saved) ? saved : {};
  const general = isRecord(source.general) ? source.general : {};
  const media = isRecord(source.media) ? source.media : {};
  const mergeAudio = isRecord(source.mergeAudio) ? source.mergeAudio : {};
  let legacyLanguage = 'en';
  try {
    legacyLanguage = window.localStorage.getItem('biolaris-language') ?? 'en';
  } catch {
    // Keep the built-in default when local storage is unavailable.
  }

  const VALID_AUDIO_FORMATS: readonly MergeAudioFormat[] = [
    'first', 'mp3', 'm4a', 'm4b', 'aac', 'wav', 'aiff', 'flac', 'ogg', 'opus', 'ac3'
  ];

  const next: AppSettings = {
    general: {
      language: typeof general.language === 'string' ? general.language : legacyLanguage,
      theme: general.theme === 'light' || general.theme === 'dark' || general.theme === 'system' ? general.theme : 'system',
      accentColor: isHexColor(general.accentColor) ? general.accentColor.toLowerCase() : DEFAULT_ACCENT_COLOR,
      launchAtStartup: typeof general.launchAtStartup === 'boolean' ? general.launchAtStartup : false,
      autoRenameOutputs: typeof general.autoRenameOutputs === 'boolean' ? general.autoRenameOutputs : true,
      desktopNotifications: typeof general.desktopNotifications === 'boolean' ? general.desktopNotifications : true,
      automaticUpdates: typeof general.automaticUpdates === 'boolean' ? general.automaticUpdates : true,
      updateCheckInterval: general.updateCheckInterval === '5m' || general.updateCheckInterval === 'weekly'
        ? general.updateCheckInterval
        : 'daily',
    },
    media: {...initialSettings.media},
    mergeAudio: {
      format: typeof mergeAudio.format === 'string' && VALID_AUDIO_FORMATS.includes(mergeAudio.format as MergeAudioFormat)
        ? (mergeAudio.format as MergeAudioFormat)
        : initialSettings.mergeAudio.format,
      addChapterMarkers: typeof mergeAudio.addChapterMarkers === 'boolean'
        ? mergeAudio.addChapterMarkers
        : initialSettings.mergeAudio.addChapterMarkers,
    },
  };

  for (const category of Object.keys(initialSettings.media) as MediaCategory[]) {
    const current = isRecord(media[category]) ? media[category] : {};
    const defaults = initialSettings.media[category];
    const formats = MEDIA_FORMATS[category];
    const requestedFormat = current.defaultFormat;
    next.media[category] = {
      defaultFormat: typeof requestedFormat === 'string' && formats.includes(requestedFormat as OutputFormat)
        ? requestedFormat as OutputFormat
        : defaults.defaultFormat,
      qualityByFormat: validQualityMap(current.qualityByFormat, defaults.qualityByFormat),
    };
  }

  return next;
}

export function saveAppSettings(settings: AppSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Apply for this session if browser storage is unavailable.
  }
}