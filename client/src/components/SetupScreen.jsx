import { useEffect, useRef, useState } from 'react';
import { readNotesFile } from '../lib/api.js';
import { MAX_EXAM_CHARS, estimateTokens, listSources, matchesArea } from '../lib/sources.js';
import SourcesManager from './SourcesManager.jsx';

const usd = (x) => (x < 0.01 ? '< 0.01' : x.toFixed(2));

const MODES = [
  {
    id: 'kurzfall',
    title: 'Kurzfälle',
    subtitle: 'Mündliche Fallbearbeitung',
    text: 'Ein Sachverhalt in drei Sätzen – danach Schritt für Schritt: Anspruchsgrundlage, Subsumtion, Rechtsfolge, Prozessuales.',
    icon: '⚖️',
  },
  {
    id: 'drill',
    title: 'Normen- & Schemata-Drill',
    subtitle: 'Schnellfragen',
    text: 'Artikelnummern, Fristen, Zuständigkeiten und Prüfungsschemata im Schnellfeuer-Tempo.',
    icon: '⚡',
  },
  {
    id: 'notizen',
    title: 'Eigene Notizen',
    subtitle: 'BGE-Zusammenfassungen',
    text: 'Laden Sie Ihre Unterlagen (.txt, .md, .pdf) hoch – geprüft wird gezielt dieser Stoff.',
    icon: '📚',
  },
];

const AREAS = [
  ['gemischt', 'Gemischt (alle Kernfächer)'],
  ['privatrecht', 'Privatrecht (ZGB, OR)'],
  ['strafrecht', 'Strafrecht (StGB, StPO)'],
  ['oeffentlich', 'Öffentliches Recht (BV, VwVG)'],
  ['zpo', 'Zivilprozessrecht & SchKG'],
];

export default function SetupScreen({ onStart, busy, health }) {
  const [mode, setMode] = useState('kurzfall');
  const [area, setArea] = useState('gemischt');
  const [notes, setNotes] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileInput = useRef(null);
  const [sources, setSources] = useState(null); // null = lädt
  const [sourcesError, setSourcesError] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [manage, setManage] = useState(false);

  useEffect(() => {
    listSources()
      .then(setSources)
      .catch((e) => {
        setSources([]);
        setSourcesError(e.message);
      });
  }, []);

  // Vorauswahl: Quellen, die zum Rechtsgebiet passen (bei eigenen Notizen alle ohne Zuordnung)
  const effArea = mode === 'notizen' ? '' : area;
  useEffect(() => {
    if (sources) setSelected(new Set(sources.filter((s) => (effArea ? matchesArea(s, effArea) : !s.areas?.length)).map((s) => s.id)));
  }, [sources, effArea]);

  const chosen = (sources ?? []).filter((s) => selected.has(s.id));
  const chosenChars = chosen.reduce((n, s) => n + s.chars, 0);
  const chosenTokens = estimateTokens(chosenChars);
  const tooMuch = chosenChars > MAX_EXAM_CHARS;
  const toggle = (id) =>
    setSelected((set) => {
      const next = new Set(set);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleFile = async (file) => {
    setFileError('');
    if (!file) return;
    try {
      setNotes(await readNotesFile(file));
    } catch (e) {
      setNotes(null);
      setFileError(e.message);
    }
  };

  const canStart = !busy && !tooMuch && (mode !== 'notizen' || notes);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:py-12">
      <div className="mb-8 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Prüfungsmodus wählen</h2>
        <p className="mt-2 text-stone-600 dark:text-stone-400">
          Simulation der mündlichen Anwaltsprüfung – auf Deutsch, per Stimme oder Tastatur.
        </p>
      </div>

      {health && !health.hasKey && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
          <strong>API-Schlüssel fehlt.</strong> Im Supabase-Projekt ist noch kein Secret <code>ANTHROPIC_API_KEY</code>{' '}
          gesetzt (Edge Functions → Secrets).
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3" role="radiogroup" aria-label="Prüfungsmodus">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-2xl border-2 p-5 text-left transition ${
              mode === m.id
                ? 'border-accent bg-white shadow-lg dark:bg-stone-900'
                : 'border-transparent bg-white/70 hover:border-stone-300 dark:bg-stone-900/60 dark:hover:border-stone-700'
            }`}
          >
            <div className="text-3xl" aria-hidden>
              {m.icon}
            </div>
            <div className="mt-3 font-semibold">{m.title}</div>
            <div className="text-xs font-medium uppercase tracking-wide text-accent">{m.subtitle}</div>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">{m.text}</p>
          </button>
        ))}
      </div>

      <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm dark:bg-stone-900">
        {mode === 'notizen' ? (
          <div>
            <label className="text-sm font-semibold">Lernunterlagen hochladen</label>
            <div
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFile(e.dataTransfer.files?.[0]);
              }}
              className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-600 hover:border-accent dark:border-stone-700 dark:text-stone-400"
            >
              {notes ? (
                <>
                  <span className="font-medium text-stone-900 dark:text-stone-100">📄 {notes.name}</span>
                  <span className="mt-1 text-xs">
                    {(notes.size / 1024).toFixed(0)} KB · {notes.type === 'pdf' ? 'PDF' : 'Text'} – klicken zum Ersetzen
                  </span>
                </>
              ) : (
                <>
                  <span className="font-medium">Datei hierher ziehen oder klicken</span>
                  <span className="mt-1 text-xs">.txt, .md oder .pdf · max. 10 MB</span>
                </>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".txt,.md,.markdown,.pdf,text/plain,text/markdown,application/pdf"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            {fileError && <p className="mt-2 text-sm text-red-600">{fileError}</p>}
          </div>
        ) : (
          <div>
            <label htmlFor="area" className="text-sm font-semibold">
              Rechtsgebiet
            </label>
            <select
              id="area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="mt-2 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-800"
            >
              {AREAS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="mt-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-stone-900">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Quellen für diese Prüfung</span>
          <button
            type="button"
            onClick={() => setManage(true)}
            disabled={!sources}
            className="rounded-full px-3 py-1 text-sm font-medium text-accent ring-1 ring-accent/30 hover:bg-accent-soft disabled:opacity-50 dark:text-green-300 dark:hover:bg-green-950/40"
          >
            {sources?.length ? 'Verwalten' : '+ Quellen hinzufügen'}
          </button>
        </div>
        {sources === null ? (
          <p className="mt-2 text-sm text-stone-500">Lädt …</p>
        ) : sources.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
            {sourcesError || (
              <>
                Artikel aus Bundesgesetzen (OR, ZGB, StGB, ZPO, SchKG, BV …) werden automatisch am geltenden Text auf fedlex
                geprüft. Für kantonales Recht (z. B. Zug) und BGE eigene Quellen hinzufügen – sonst zitiert der Prüfer diese aus
                dem Gedächtnis, <strong>ungeprüft</strong>.
              </>
            )}
          </p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              {sources.map((s) => {
                const on = selected.has(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(s.id)}
                    className={`flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm ring-1 transition ${
                      on
                        ? 'bg-accent-soft font-medium text-accent ring-accent/30 dark:bg-green-950/50 dark:text-green-300'
                        : 'text-stone-500 ring-stone-200 hover:ring-stone-300 dark:ring-stone-700'
                    }`}
                  >
                    <span aria-hidden>{on ? '✓' : '+'}</span>
                    <span className="truncate">{s.name}</span>
                  </button>
                );
              })}
            </div>
            <p className={`mt-3 text-xs ${tooMuch ? 'text-red-600' : 'text-stone-500'}`}>
              {chosen.length === 0
                ? 'Keine Quelle gewählt – nur Bundesgesetze werden geprüft (fedlex).'
                : tooMuch
                  ? `Zu umfangreich: ca. ${chosenTokens.toLocaleString('de-CH')} Tokens (max. ca. ${estimateTokens(MAX_EXAM_CHARS).toLocaleString('de-CH')}). Bitte weniger auswählen.`
                  : `${chosen.length} ${chosen.length === 1 ? 'Quelle' : 'Quellen'} · ca. ${chosenTokens.toLocaleString('de-CH')} Tokens · Zusatzkosten ca. $${usd(
                      (chosenTokens * 5) / 1e6,
                    )} beim Start, danach ca. $${usd((chosenTokens * 0.2) / 1e6)} pro Antwort`}
            </p>
          </>
        )}
      </div>

      {manage && sources && (
        <SourcesManager sources={sources} setSources={setSources} defaultArea={effArea} onClose={() => setManage(false)} />
      )}

      <div className="mt-8 flex flex-col items-center gap-3">
        <button
          type="button"
          disabled={!canStart}
          onClick={() => onStart({ mode, area, notes: mode === 'notizen' ? notes : null, sourceIds: chosen.map((s) => s.id) })}
          className="rounded-full bg-accent px-8 py-3 text-lg font-semibold text-white shadow-lg transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Prüfung wird vorbereitet …' : 'Prüfung starten'}
        </button>
        <p className="max-w-xl text-center text-xs text-stone-500">
          Hinweis: KI-generierte Inhalte können Fehler enthalten. Normen und BGE-Fundstellen bitte stets im
          Gesetz bzw. auf bger.ch überprüfen.
        </p>
      </div>
    </div>
  );
}
