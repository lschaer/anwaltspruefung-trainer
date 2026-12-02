import { useEffect, useRef, useState } from 'react';

// Hebt Normzitate (Art. … OR) und BGE-Fundstellen im Protokoll hervor.
const LAWS = 'ZGB|OR|StGB|StPO|BV|VwVG|BGG|ZPO|SchKG|IPRG|EMRK|SVG|VGG';
const CITE_RE = new RegExp(
  `(BGE\\s\\d{2,3}\\s(?:Ia|Ib|IV|VI|V|III|II|I)\\s\\d+(?:\\sE\\.\\s?[\\d.]*\\d)?` +
    `|Art\\.\\s?\\d+[a-z]{0,6}(?:\\s(?:Abs\\.|lit\\.|Ziff\\.|Bst\\.)\\s?\\w+)*(?:\\s?ff?\\.)?(?:\\s(?:${LAWS})(?![\\p{L}]))?)`,
  'gu',
);

export function Highlighted({ text }) {
  const parts = String(text).split(CITE_RE);
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="cite">
        {p}
      </mark>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function Entry({ entry }) {
  const [open, setOpen] = useState(false);
  const examiner = entry.role === 'examiner';
  return (
    <li className={`flex gap-3 ${examiner ? '' : 'flex-row-reverse'}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          examiner ? 'bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900' : 'bg-accent text-white'
        }`}
        aria-hidden
      >
        {examiner ? 'PE' : 'Sie'}
      </div>
      <div className={`min-w-0 max-w-[85%] ${examiner ? '' : 'text-right'}`}>
        <div className="mb-0.5 text-[11px] uppercase tracking-wide text-stone-500">
          {examiner ? 'Prüfungsexperte' : 'Kandidat/in'} · {entry.time}
        </div>
        <div
          className={`inline-block rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed ${
            examiner
              ? 'rounded-tl-sm bg-white shadow-sm dark:bg-stone-800'
              : 'rounded-tr-sm bg-accent-soft dark:bg-green-950/50'
          } ${entry.error ? 'border border-red-400' : ''}`}
        >
          <Highlighted text={entry.text} />
        </div>
        {examiner && (entry.citations?.length > 0 || entry.legalNotes) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {entry.citations?.map((c) => (
              <span
                key={c}
                className="rounded-full bg-lime-100 px-2 py-0.5 text-[11px] font-medium text-lime-900 dark:bg-lime-900/40 dark:text-lime-200"
              >
                {c}
              </span>
            ))}
            {entry.legalNotes && (
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="text-[11px] font-medium text-stone-500 underline-offset-2 hover:underline"
                aria-expanded={open}
              >
                {open ? 'Notizen ausblenden' : 'Notizen'}
              </button>
            )}
          </div>
        )}
        {open && entry.legalNotes && (
          <div className="mt-1.5 whitespace-pre-line rounded-lg bg-stone-50 p-2.5 text-xs text-stone-700 dark:bg-stone-900 dark:text-stone-300">
            <Highlighted text={entry.legalNotes} />
          </div>
        )}
      </div>
    </li>
  );
}

export default function Transcript({ entries, interim, thinking }) {
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length, interim, thinking]);

  return (
    <ol className="space-y-4 p-4" aria-live="polite">
      {entries.length === 0 && !thinking && (
        <li className="py-10 text-center text-sm text-stone-500">Das Protokoll erscheint hier.</li>
      )}
      {entries.map((e) => (
        <Entry key={e.id} entry={e} />
      ))}
      {interim && (
        <li className="flex flex-row-reverse gap-3 opacity-70">
          <div className="h-8 w-8 shrink-0" />
          <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-dashed border-red-300 px-3.5 py-2 text-sm italic dark:border-red-800">
            {interim} …
          </div>
        </li>
      )}
      {thinking && (
        <li className="flex gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-800 text-xs font-bold text-white dark:bg-stone-200 dark:text-stone-900">
            PE
          </div>
          <div className="flex items-center gap-1 rounded-2xl bg-white px-4 py-3 shadow-sm dark:bg-stone-800">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </li>
      )}
      <li ref={endRef} aria-hidden />
    </ol>
  );
}
