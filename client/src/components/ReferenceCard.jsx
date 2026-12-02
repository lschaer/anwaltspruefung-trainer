import { Highlighted } from './Transcript.jsx';

export default function ReferenceCard({ notes, citations, allCitations }) {
  return (
    <section className="border-b border-stone-200 bg-lime-50/70 p-4 dark:border-stone-800 dark:bg-lime-950/20">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-lime-900 dark:text-lime-300">
        <span aria-hidden>§</span> Normen &amp; Fundstellen
      </h3>
      {notes || citations?.length ? (
        <>
          {notes && (
            <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-stone-800 dark:text-stone-200">
              <Highlighted text={notes} />
            </div>
          )}
          {citations?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {citations.map((c) => (
                <span key={c} className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-lime-900 shadow-sm dark:bg-stone-900 dark:text-lime-200">
                  {c}
                </span>
              ))}
            </div>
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
              <span key={c} className="rounded bg-white/80 px-1.5 py-0.5 dark:bg-stone-900">
                {c}
              </span>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
