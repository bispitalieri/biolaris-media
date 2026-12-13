import type {FileType, OutputFormat} from '../media';
import type {MediaCategory} from './model';
import {loadAppSettings} from './storage';

const fileMap: Record<string, MediaCategory> = {
  audio: 'audio',
  video: 'videos',
  pdf: 'pdf',
  image: 'images',
  raw: 'images',
};

export function getConfiguredFormat(fileType: FileType): OutputFormat {
  const category: MediaCategory | undefined = fileMap[fileType] ?? undefined;
  if (!category) return 'jpg';
  return loadAppSettings().media[category].defaultFormat;
}

export function getConfiguredQuality(fileType: FileType, format: OutputFormat): number {
  const category: MediaCategory | undefined = fileMap[fileType] ?? undefined;
  if (!category) return 80;
  return loadAppSettings().media[category].qualityByFormat[format] ?? 80;
}