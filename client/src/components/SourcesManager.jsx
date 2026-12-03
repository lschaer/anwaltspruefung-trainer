import { useRef, useState } from 'react';
import { SOURCE_AREAS, addSource, deleteSource, estimateTokens, extractText, updateSource } from '../lib/sources.js';

const fmt = (n) => n.toLocaleString('de-CH');

/** Modal: eigene Quellen hochladen, Rechtsgebieten zuordnen, umbenennen, löschen. */
export default function SourcesManager({ sources, setSources, defaultArea, onClose }) {
  const [busy, setBusy] = useState(null); // { name, progress }
  const [error, setError] = useState('');
  const fileInput = useRef(null);

  const upload = async (files) => {
    setError('');
    for (const file of [...(files ?? [])]) {
      try {
        setBusy({ name: file.name, progress: 0 });
        const content = await extractText(file, (p) => setBusy({ name: file.name, progress: p }));
        const areas = defaultArea && defaultArea !== 'gemischt' ? [defaultArea] : [];
        const row = await addSource({ name: file.name.replace(/\.(pdf|txt|md|markdown)$/i, ''), content, areas });
        setSources((list) => [...list, row]);
      } catch (e) {
        setError(`${file.name}: ${e.message}`);
      }
    }
    setBusy(null);
  };

  const patch = async (id, change) => {
    const before = sources;
    setSources((list) => list.map((s) => (s.id === id ? { ...s, ...change } : s)));
    try {
      await updateSource(id, change);
    } catch (e) {
      setSources(before);
      setError(e.message);
    }
  };

  const remove = async (s) => {
    if (!window.confirm(`«${s.name}» endgültig löschen?`)) return;
    try {
      await deleteSource(s.id);
      setSources((list) => list.filter((x) => x.id !== s.id));
    } catch (e) {
      setError(e.message);
    }
  };

  const total = sources.reduce((n, s) => n + s.chars, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/60 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sources-title"
      onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl dark:bg-stone-900">
        <header className="flex items-center justify-between border-b border-stone-200 px-5 py-4 dark:border-stone-800">
          <h2 id="sources-title" className="text-lg font-bold">
            Meine Quellen
          </h2>
          <button type="button" onClick={onClose} disabled={Boolean(busy)} className="rounded-full p-1 text-stone-500 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800" aria-label="Schliessen">
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Kantonale Erlasse, Entscheide oder eigene Zusammenfassungen. Der Prüfer zitiert kantonales Recht und BGE dann nur
            noch aus diesen Quellen, und jede Fundstelle wird automatisch abgeglichen. Bundesgesetze müssen Sie nicht hochladen –
            sie werden direkt an fedlex geprüft. Erlasse gibt es als PDF auf{' '}
            <a href="https://www.fedlex.admin.ch" target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
              fedlex.admin.ch
            </a>{' '}
            und für Zug auf{' '}
            <a href="https://bgs.zg.ch" target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
              bgs.zg.ch
            </a>
            .
          </p>

          <div
            onClick={() => !busy && fileInput.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy) upload(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-600 dark:border-stone-700 dark:text-stone-400 ${
              busy ? 'cursor-wait' : 'cursor-pointer hover:border-accent'
            }`}
          >
            {busy ? (
              <>
                <span className="font-medium text-stone-900 dark:text-stone-100">«{busy.name}» wird gelesen …</span>
                <span className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                  <span className="block h-full bg-accent transition-all" style={{ width: `${Math.round(busy.progress * 100)}%` }} />
                </span>
              </>
            ) : (
              <>
                <span className="font-medium">PDF, .txt oder .md hierher ziehen oder klicken</span>
                <span className="mt-1 text-xs">Mehrere Dateien möglich · nur der Text wird gespeichert</span>
              </>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
            className="hidden"
            onChange={(e) => {
              upload(e.target.files);
              e.target.value = '';
            }}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}

          {sources.length > 0 && (
            <ul className="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200 dark:divide-stone-800 dark:ring-stone-800">
              {sources.map((s) => (
                <li key={s.id} className="space-y-2 px-3 py-3">
                  <div className="flex items-center gap-2">
                    <span aria-hidden>📄</span>
                    <input
                      defaultValue={s.name}
                      onBlur={(e) => {
                        const name = e.target.value.trim();
                        if (name && name !== s.name) patch(s.id, { name });
                        else e.target.value = s.name;
                      }}
                      className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-sm font-medium hover:bg-stone-50 focus:bg-stone-50 focus:outline-none focus:ring-1 focus:ring-accent/40 dark:hover:bg-stone-800 dark:focus:bg-stone-800"
                      aria-label="Name der Quelle"
                    />
                    <span className="shrink-0 text-xs text-stone-500">{fmt(estimateTokens(s.chars))} Tokens</span>
                    <button
                      type="button"
                      onClick={() => remove(s)}
                      className="shrink-0 rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      aria-label={`${s.name} löschen`}
                      title="Löschen"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                      </svg>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-7">
                    {SOURCE_AREAS.map(([id, label]) => {
                      const on = s.areas?.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => patch(s.id, { areas: on ? s.areas.filter((a) => a !== id) : [...(s.areas ?? []), id] })}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 transition ${
                            on
                              ? 'bg-accent-soft text-accent ring-accent/30 dark:bg-green-950/50 dark:text-green-300'
                              : 'text-stone-500 ring-stone-200 hover:ring-stone-300 dark:ring-stone-700'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                    {!s.areas?.length && <span className="text-xs text-stone-400">· gilt für alle Gebiete</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-stone-200 px-5 py-3 text-xs text-stone-500 dark:border-stone-800">
          <span>
            {sources.length} {sources.length === 1 ? 'Quelle' : 'Quellen'} · {fmt(estimateTokens(total))} Tokens
          </span>
          <button type="button" onClick={onClose} disabled={Boolean(busy)} className="rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
            Fertig
          </button>
        </footer>
      </div>
    </div>
  );
}
