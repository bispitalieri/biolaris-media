import {faGear, faKeyboard, faMusic} from '@fortawesome/free-solid-svg-icons';
import {isTauri} from '@tauri-apps/api/core';
import {useTranslation} from 'react-i18next';
import {matchesSearch, settingsCardClass} from '../utils';
import {CardHeading} from './SettingsControls';

export const SHORTCUT_LIST = [
  {key: '1', label: 'convert' as const},
  {key: '2', label: 'compress' as const},
  {key: '3', label: 'crop' as const},
  {key: '4', label: 'combineVideos' as const},
  {key: '5', label: 'slideshow' as const},
  {key: '6', label: 'appIcon' as const},
  {key: '7', label: 'removeBackground' as const},
  {key: '8', label: 'vectorize' as const},
  {key: '9', label: 'downloadVideo' as const},
  {key: '0', label: 'mergeAudio' as const},
  {key: '-', label: 'splitByChapter' as const},
];

export function ShortcutsSettings({searchQuery}: Readonly<{ searchQuery: string }>) {
  const {t} = useTranslation('settings');
  const modKey = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl';

  return (
    <div>
      {matchesSearch(searchQuery, t('settingsShortcutsMedia'), ...SHORTCUT_LIST.slice(0, 9).map((item) => t(item.label))) && <section className={settingsCardClass}>
        <div className="mb-4">
          <CardHeading icon={faKeyboard} title={t('settingsShortcutsMedia')} description={t('settingsShortcutsDescription')} color="text-amber-400" />
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(0, 9).map((item) => (
            !matchesSearch(searchQuery, t('settingsShortcutsMedia'), t(item.label)) ? null :
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsShortcutsAudio'), ...SHORTCUT_LIST.slice(9, 11).map((item) => t(item.label))) && <section className={settingsCardClass}>
        <div className="mb-4">
          <CardHeading icon={faMusic} title={t('settingsShortcutsAudio')} description={t('settingsShortcutsDescription')} color="text-pink-400" />
        </div>
        <div className="space-y-2">
          {SHORTCUT_LIST.slice(9, 11).map((item) => (
            !matchesSearch(searchQuery, t('settingsShortcutsAudio'), t(item.label)) ? null :
            <div key={item.key} className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
              <span className="text-sm text-zinc-200">{t(item.label)}</span>
              <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
                {modKey} {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>}

      {matchesSearch(searchQuery, t('settingsShortcutsSettings'), t('settings')) && <section className={settingsCardClass}>
        <div className="mb-4">
          <CardHeading icon={faGear} title={t('settingsShortcutsSettings')} description={t('settingsShortcutsDescription')} color="text-blue-400" />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-zinc-800/50 px-4 py-2.5">
            <span className="text-sm text-zinc-200">{t('settings')}</span>
            <kbd className="rounded-lg border border-zinc-600 bg-zinc-700 px-2.5 py-1 text-xs font-mono text-zinc-200">
              {modKey} ,
            </kbd>
          </div>
        </div>
      </section>}

      {!isTauri() && (
        <p className="mt-4 text-xs text-amber-300">{t('settingsShortcutsNote')}</p>
      )}
    </div>
  );
}