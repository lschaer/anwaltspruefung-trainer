import { Highlighted } from './Transcript.jsx';
import CitationChip from './CitationChip.jsx';

export default function ReferenceCard({ notes, citations, allCitations }) {
  const list = citations ?? [];
  const proven = list.filter((c) => c.status === 'belegt');
  const unproven = list.filter((c) => c.status === 'unbelegt');
  return (
    <section className="border-b border-stone-200 bg-lime-50/70 p-4 dark:border-stone-800 dark:bg-lime-950/20">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-lime-900 dark:text-lime-300">
        <span aria-hidden>§</span> Normen &amp; Fundstellen
      </h3>
      {notes || list.length ? (
        <>
          {notes && (
            <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-stone-800 dark:text-stone-200">
              <Highlighted text={notes} />
            </div>
          )}
          {list.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {list.map((c) => (
                <CitationChip key={c.ref ?? c} c={c} />
              ))}
            </div>
          )}
          {unproven.length > 0 && (
            <ul className="mt-2 space-y-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {unproven.map((c) => (
                <li key={c.ref}>
                  ⚠ <strong>{c.ref}</strong>: {c.note || 'in Ihren Quellen nicht gefunden'} Möglicherweise falsch – bitte selbst
                  prüfen.
                </li>
              ))}
            </ul>
          )}
          {proven.length > 0 && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-medium text-stone-600 dark:text-stone-400">Belegstellen anzeigen</summary>
              <ul className="mt-1.5 space-y-1.5">
                {proven.map((c) => (
                  <li key={c.ref} className="rounded-lg bg-white/80 p-2 text-stone-700 dark:bg-stone-900 dark:text-stone-300">
                    <span className="font-semibold">{c.ref}</span> · <span className="text-stone-500">{c.source}</span>
                    <div className="mt-0.5 whitespace-pre-line italic">«{c.quote}»</div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-stone-500">Einschlägige Normen erscheinen hier, sobald sie besprochen werden.</p>
      )}
      {allCitations.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-medium text-stone-600 dark:text-stone-400">
            Alle zitierten Fundstellen ({allCitations.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-1">
            {allCitations.map((c) => (
              <CitationChip key={c.ref ?? c} c={c} small />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
