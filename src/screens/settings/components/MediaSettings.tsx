import {useTranslation} from 'react-i18next';
import {faFilePdf, faGear, faImage, faMusic, faVideo} from '@fortawesome/free-solid-svg-icons';
import {MEDIA_FORMATS, type AppSettings, type MediaCategory} from '@/lib/settings';
import {matchesSearch, settingsCardClass, tabIconColors} from '../utils';
import {CardHeading, SelectControl} from './SettingsControls';

type MediaSettingsProps = {
  category: MediaCategory;
  settings: AppSettings;
  title: string;
  searchQuery: string;
  onDefaultFormatChange: (format: string) => void;
  onQualityChange: (format: string, quality: number) => void;
};

export function MediaSettings({category, settings, title, searchQuery, onDefaultFormatChange, onQualityChange}: Readonly<MediaSettingsProps>) {
  const {t} = useTranslation('settings');
  const categorySettings = settings.media[category];
  const formats = MEDIA_FORMATS[category];
  const showAllFormats = matchesSearch(searchQuery, t('settingsQualityByFormat'), t('settingsQualityByFormatDescription'));

  return (
    <div className="space-y-4">
      {matchesSearch(searchQuery, t('settingsDefaultOutputFormat'), t('settingsDefaultOutputFormatDescription', {category: title.toLowerCase()}), categorySettings.defaultFormat, ...formats) && <section className={settingsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CardHeading icon={category === 'images' ? faImage : category === 'audio' ? faMusic : category === 'videos' ? faVideo : faFilePdf} title={t('settingsDefaultOutputFormat')} description={t('settingsDefaultOutputFormatDescription', {category: title.toLowerCase()})} color={tabIconColors[category]} compact />
          <div className="w-full sm:w-48">
            <SelectControl id="default-format" value={categorySettings.defaultFormat} onChange={(event) => onDefaultFormatChange(event.target.value)}>
              {formats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
            </SelectControl>
          </div>
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsQualityByFormat'), t('settingsQualityByFormatDescription'), ...formats) && <section className={settingsCardClass}>
        <CardHeading icon={faGear} title={t('settingsQualityByFormat')} description={t('settingsQualityByFormatDescription')} color="text-teal-400" />
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {formats.map((format) => {
            const quality = categorySettings.qualityByFormat[format] ?? 80;
            if (!showAllFormats && !matchesSearch(searchQuery, format, t('settingsQualityForFormat', {format: format.toUpperCase()}))) return null;
            return (
              <label key={format} className="block min-w-0">
                <span className="mb-2 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-zinc-200">{format.toUpperCase()}</span>
                  <span className="tabular-nums text-zinc-400">{quality}%</span>
                </span>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={quality}
                  aria-label={t('settingsQualityForFormat', {format: format.toUpperCase()})}
                  onChange={(event) => onQualityChange(format, Number(event.target.value))}
                  className="w-full accent-blue-500"
                />
              </label>
            );
          })}
        </div>
      </section>}
    </div>
  );
}