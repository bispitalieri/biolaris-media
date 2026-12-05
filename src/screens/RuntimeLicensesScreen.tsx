import {useEffect, useState} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faXmark} from '@fortawesome/free-solid-svg-icons';
import {invoke, isTauri} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {useTranslation} from 'react-i18next';

type RuntimeLicenseEntry = {name: string; author: string; license: string; dependencyOf?: string};
type RuntimeLicenseRow = {entry: RuntimeLicenseEntry; depth: number};

function buildRuntimeLicenseRows(entries: RuntimeLicenseEntry[]): RuntimeLicenseRow[] {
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
  const append = (entry: RuntimeLicenseEntry, depth: number) => {
    if (visited.has(entry)) return;
    visited.add(entry);
    rows.push({entry, depth});
    for (const child of entriesByParent.get(entry.name) ?? []) append(child, depth + 1);
  };

  for (const entry of entries) {
    if (!entry.dependencyOf || !entriesByName.has(entry.dependencyOf)) append(entry, 0);
  }
  for (const entry of entries) append(entry, 0);
  return rows;
}

export function RuntimeLicensesScreen() {
  const {t} = useTranslation();
  const [entries, setEntries] = useState<RuntimeLicenseEntry[]>([]);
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
  const rows = buildRuntimeLicenseRows(entries);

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

      <main className="min-h-0 flex-1 overflow-auto p-5">
        {loading ? (
          <p className="py-8 text-center text-sm text-zinc-400" role="status">{t('runtimeLicensesLoading')}</p>
        ) : loadError ? (
          <p className="py-8 text-center text-sm text-red-300" role="alert">{t('runtimeLicensesLoadError')}</p>
        ) : entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-400">{t('runtimeLicensesEmpty')}</p>
        ) : (
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="sticky top-0 bg-zinc-950 text-xs uppercase tracking-wide text-zinc-400">
              <tr>
                <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesName')}</th>
                <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesAuthor')}</th>
                <th scope="col" className="border-b border-zinc-700 px-3 py-3">{t('runtimeLicensesLicense')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({entry, depth}) => (
                <tr key={`${entry.dependencyOf ?? 'runtime'}-${entry.name}-${entry.author}-${entry.license}`} className="odd:bg-zinc-800/40">
                  <td className="border-b border-zinc-800 px-3 py-3 font-medium text-zinc-100" style={{paddingLeft: `${0.75 + depth * 1.5}rem`}}>
                    {depth > 0 && <span aria-hidden="true" className="mr-2 text-zinc-500">↳</span>}
                    {entry.name}
                  </td>
                  <td className="border-b border-zinc-800 px-3 py-3 text-zinc-300">{entry.author}</td>
                  <td className="border-b border-zinc-800 px-3 py-3 font-mono text-xs text-violet-200">{entry.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  );
}