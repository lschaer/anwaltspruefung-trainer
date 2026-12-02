function Section({ title, icon, children, tone = 'slate' }) {
  const tones = {
    green: 'border-green-500',
    red: 'border-swiss',
    amber: 'border-amber-500',
    blue: 'border-blue-500',
    slate: 'border-slate-400',
  };
  return (
    <section className={`border-l-4 ${tones[tone]} pl-4`}>
      <h3 className="mb-2 flex items-center gap-2 font-semibold">
        <span aria-hidden>{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

const Empty = () => <p className="text-sm text-slate-500">Keine Punkte.</p>;

export default function DebriefModal({ loading, error, debrief, onClose, onRestart, onRetry }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="debrief-title">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl dark:bg-slate-900">
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 id="debrief-title" className="text-lg font-bold">
            Prüfungs-Feedback (Auswertung)
          </h2>
          {!loading && (
            <button type="button" onClick={onClose} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Schliessen">
              ✕
            </button>
          )}
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex flex-col items-center gap-3 py-16 text-slate-600 dark:text-slate-400">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-swiss" />
              Die Prüfungsexpertin wertet Ihre Prüfung aus …
            </div>
          )}
          {error && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
              {error}
              <button type="button" onClick={onRetry} className="ml-3 font-semibold underline">
                Erneut versuchen
              </button>
            </div>
          )}
          {debrief && (
            <>
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Gesamteinschätzung</div>
                <p className="mt-1 leading-relaxed">{debrief.gesamteinschaetzung}</p>
                {debrief.notenschaetzung && (
                  <span className="mt-3 inline-block rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white dark:bg-white dark:text-slate-900">
                    Tendenz: {debrief.notenschaetzung}
                  </span>
                )}
              </div>

              <Section title="Starke Argumente" icon="✅" tone="green">
                {debrief.staerken?.length ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm">{debrief.staerken.map((s, i) => <li key={i}>{s}</li>)}</ul>
                ) : (
                  <Empty />
                )}
              </Section>

              <Section title="Verpasste Normen & Rechtsprechung" icon="📕" tone="red">
                {debrief.verpassteNormen?.length ? (
                  <ul className="space-y-2 text-sm">
                    {debrief.verpassteNormen.map((n, i) => (
                      <li key={i}>
                        <span className="cite">{n.norm}</span> – {n.hinweis}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty />
                )}
              </Section>

              <Section title="Unpräzise Terminologie" icon="🗣️" tone="amber">
                {debrief.terminologie?.length ? (
                  <ul className="space-y-2 text-sm">
                    {debrief.terminologie.map((t, i) => (
                      <li key={i}>
                        <span className="line-through decoration-red-500">{t.verwendet}</span> →{' '}
                        <strong>{t.korrekt}</strong>
                        <span className="block text-slate-600 dark:text-slate-400">{t.erklaerung}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty />
                )}
              </Section>

              <Section title="Methodik (Schema & Subsumtion)" icon="🧭" tone="blue">
                <p className="text-sm leading-relaxed">{debrief.methodik}</p>
              </Section>

              <Section title="Empfehlungen" icon="🎯">
                {debrief.empfehlungen?.length ? (
                  <ol className="list-decimal space-y-1 pl-5 text-sm">{debrief.empfehlungen.map((s, i) => <li key={i}>{s}</li>)}</ol>
                ) : (
                  <Empty />
                )}
              </Section>
            </>
          )}
        </div>

        {!loading && (
          <footer className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
            <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
              Zurück zum Protokoll
            </button>
            <button type="button" onClick={onRestart} className="rounded-full bg-swiss px-5 py-2 text-sm font-semibold text-white hover:bg-swiss-dark">
              Neue Prüfung
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
