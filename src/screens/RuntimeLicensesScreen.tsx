import {useEffect, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faChevronDown, faChevronRight, faXmark} from '@fortawesome/free-solid-svg-icons';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {useTranslation} from 'react-i18next';

type RuntimeLicenseEntry = {name: string; author: string; license: string; dependencyOf?: string};
type RuntimeLicenseRow = {entry: RuntimeLicenseEntry; depth: number; hasDependencies: boolean; visible: boolean};

function buildRuntimeLicenseRows(entries: RuntimeLicenseEntry[], expandedDependencies: Set<RuntimeLicenseEntry>): RuntimeLicenseRow[] {
  const entriesByParent = new Map<string, RuntimeLicenseEntry[]>();
  const entriesByName = new Set(entries.map((entry) => entry.name));
  for (const entry of entries) {
    if (!entry.dependencyOf) continue;
    const siblings = entriesByParent.get(entry.dependencyOf) ?? [];
    siblings.push(entry);
    entriesByParent.set(entry.dependencyOf, siblings);
  }

  const rows: RuntimeLicenseRow[] = [];
  const visited = new Set<RuntimeLicenseEntry>();
  const append = (entry: RuntimeLicenseEntry, depth: number, visible: boolean) => {
    if (visited.has(entry)) return;
    visited.add(entry);
    const children = entriesByParent.get(entry.name) ?? [];
    rows.push({entry, depth, hasDependencies: children.length > 0, visible});
    for (const child of children) append(child, depth + 1, visible && expandedDependencies.has(entry));
  };

  for (const entry of entries) {
    if (!entry.dependencyOf || !entriesByName.has(entry.dependencyOf)) append(entry, 0, true);
  }
  for (const entry of entries) append(entry, 0, true);
  return rows;
}

export function RuntimeLicensesScreen() {
  const {t} = useTranslation();
  const [entries, setEntries] = useState<RuntimeLicenseEntry[]>([]);
  const [expandedDependencies, setExpandedDependencies] = useState<Set<RuntimeLicenseEntry>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    const loadRuntimeLicenses = async () => {
      if (!isTauri()) {
        setLoadError(true);
        setLoading(false);
        return;
      }

      try {
        const runtimeLicenses = await invoke<RuntimeLicenseEntry[]>('get_runtime_licenses');
        if (active) setEntries(runtimeLicenses);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadRuntimeLicenses();
    return () => {
      active = false;
    };
  }, []);

  const closeWindow = () => {
    if (isTauri()) void getCurrentWindow().close();
    else window.close();
  };
  const rows = buildRuntimeLicenseRows(entries, expandedDependencies);

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
        <h1 className="text-lg font-semibold">{t('runtimeLicensesTitle')}</h1>
        <button
          type="button"
          autoFocus
          onClick={closeWindow}
          aria-label={t('runtimeLicensesClose')}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-zinc-700 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </header>

      <main className="min-h-0 flex-1 overflow-auto">
        <div className="px-5 pb-5">
          {loading ? (
            <p className="py-8 pt-5 text-center text-sm text-zinc-400" role="status">{t('runtimeLicensesLoading')}</p>
          ) : loadError ? (
            <p className="py-8 pt-5 text-center text-sm text-red-300" role="alert">{t('runtimeLicensesLoadError')}</p>
          ) : entries.length === 0 ? (
            <p className="py-8 pt-5 text-center text-sm text-zinc-400">{t('runtimeLicensesEmpty')}</p>
          ) : (
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th scope="col" className="sticky top-0 z-10 border-b border-zinc-700 bg-zinc-950 px-3 py-3">{t('runtimeLicensesName')}</th>
                  <th scope="col" className="sticky top-0 z-10 border-b border-zinc-700 bg-zinc-950 px-3 py-3">{t('runtimeLicensesAuthor')}</th>
                  <th scope="col" className="sticky top-0 z-10 border-b border-zinc-700 bg-zinc-950 px-3 py-3">{t('runtimeLicensesLicense')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.filter(({visible}) => visible).map(({entry, depth, hasDependencies}) => {
                  const isExpandedRuntime = depth === 0 && hasDependencies && expandedDependencies.has(entry);
                  const stickyCellClass = isExpandedRuntime ? 'sticky top-[41px] z-0 bg-zinc-900' : '';

                  return (
                    <tr key={`${entry.dependencyOf ?? 'runtime'}-${entry.name}-${entry.author}-${entry.license}`} className="odd:bg-zinc-800/40">
                      <td className={`${stickyCellClass} border-b border-zinc-800 px-3 py-3 font-medium text-zinc-100`} style={{paddingLeft: `${0.75 + depth * 1.5}rem`}}>
                        {depth > 0 && <span aria-hidden="true" className="mr-2 text-zinc-500">↳</span>}
                        {entry.name}
                        {hasDependencies && (
                          <button
                            type="button"
                            aria-expanded={expandedDependencies.has(entry)}
                            aria-label={`${t(expandedDependencies.has(entry) ? 'runtimeLicensesHideDependencies' : 'runtimeLicensesShowDependencies')}: ${entry.name}`}
                            onClick={() => setExpandedDependencies((previous) => {
                              const next = new Set(previous);
                              if (next.has(entry)) next.delete(entry);
                              else next.add(entry);
                              return next;
                            })}
                            className="ml-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-violet-300 transition hover:bg-zinc-700 hover:text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
                          >
                            <FontAwesomeIcon icon={expandedDependencies.has(entry) ? faChevronDown : faChevronRight} className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                      <td className={`${stickyCellClass} border-b border-zinc-800 px-3 py-3 text-zinc-300`}>{entry.author}</td>
                      <td className={`${stickyCellClass} border-b border-zinc-800 px-3 py-3 font-mono text-xs text-violet-200`}>{entry.license}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}