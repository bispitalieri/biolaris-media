import {faCircleInfo, faFilePdf, faGear, faImage, faKeyboard, faMusic, faVideo} from '@fortawesome/free-solid-svg-icons';
import type {MediaCategory} from '../../lib/settings';

export type SettingsTab = 'general' | 'shortcuts' | 'about' | MediaCategory;

export const tabIcons = {
  general: faGear,
  shortcuts: faKeyboard,
  about: faCircleInfo,
  images: faImage,
  audio: faMusic,
  videos: faVideo,
  pdf: faFilePdf,
};

export const mediaCategories: MediaCategory[] = ['images', 'audio', 'videos', 'pdf'];

export const tabTranslationKeys: Record<SettingsTab, 'settingsTabGeneral' | 'settingsTabShortcuts' | 'settingsTabAbout' | 'settingsTabImages' | 'settingsTabAudio' | 'settingsTabVideos' | 'settingsTabPdf'> = {
  general: 'settingsTabGeneral',
  shortcuts: 'settingsTabShortcuts',
  about: 'settingsTabAbout',
  images: 'settingsTabImages',
  audio: 'settingsTabAudio',
  videos: 'settingsTabVideos',
  pdf: 'settingsTabPdf',
};

export const mediaDescriptionKeys: Record<MediaCategory, 'settingsImagesDescription' | 'settingsAudioDescription' | 'settingsVideosDescription' | 'settingsPdfDescription'> = {
  images: 'settingsImagesDescription',
  audio: 'settingsAudioDescription',
  videos: 'settingsVideosDescription',
  pdf: 'settingsPdfDescription',
};

export const settingsTabs: SettingsTab[] = ['general', 'shortcuts', ...mediaCategories, 'about'];
export const accentPresets = ['#0a84ff', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#5e5ce6'];
export const settingsCardClass = 'settings-card rounded-xl border border-[color:var(--settings-card-border)] bg-zinc-900/70 p-5';

export const tabIconColors: Record<SettingsTab, string> = {
  general: 'text-blue-400',
  shortcuts: 'text-amber-400',
  about: 'text-cyan-400',
  images: 'text-purple-400',
  audio: 'text-pink-400',
  videos: 'text-orange-400',
  pdf: 'text-red-400',
};

export function matchesSearch(query: string, ...values: string[]) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return normalizedQuery.length === 0 || values.join(' ').toLocaleLowerCase().includes(normalizedQuery);
}