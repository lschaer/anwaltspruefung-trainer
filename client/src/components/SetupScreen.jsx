import { useRef, useState } from 'react';
import { readNotesFile } from '../lib/api.js';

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

  const canStart = !busy && (mode !== 'notizen' || notes);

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

      <div className="mt-8 flex flex-col items-center gap-3">
        <button
          type="button"
          disabled={!canStart}
          onClick={() => onStart({ mode, area, notes: mode === 'notizen' ? notes : null })}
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
