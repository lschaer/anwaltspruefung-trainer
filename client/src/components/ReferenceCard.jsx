import { Highlighted } from './Transcript.jsx';

export default function ReferenceCard({ notes, citations, allCitations }) {
  return (
    <section className="border-b border-slate-200 bg-amber-50/70 p-4 dark:border-slate-800 dark:bg-amber-950/20">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
        <span aria-hidden>§</span> Normen &amp; Fundstellen
      </h3>
      {notes || citations?.length ? (
        <>
          {notes && (
            <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              <Highlighted text={notes} />
            </div>
          )}
          {citations?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {citations.map((c) => (
                <span key={c} className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-amber-900 shadow-sm dark:bg-slate-900 dark:text-amber-200">
                  {c}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Einschlägige Normen erscheinen hier, sobald sie besprochen werden.</p>
      )}
      {allCitations.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-400">
            Alle zitierten Fundstellen ({allCitations.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-1">
            {allCitations.map((c) => (
              <span key={c} className="rounded bg-white/80 px-1.5 py-0.5 dark:bg-slate-900">
                {c}
              </span>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
