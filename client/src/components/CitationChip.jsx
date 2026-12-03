const STYLES = {
  belegt: 'bg-lime-100 text-lime-900 dark:bg-lime-900/40 dark:text-lime-200',
  unbelegt: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800',
  ungeprueft: 'bg-white text-stone-700 ring-1 ring-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:ring-stone-700',
};

export function citationTitle(c) {
  if (c.status === 'belegt') return `Belegt (${c.source}): «${c.quote}»`;
  if (c.status === 'unbelegt') return `Nicht belegt: ${c.note || 'In Ihren Quellen nicht gefunden'} – bitte selbst prüfen.`;
  return 'Ungeprüft: Kein Bundesgesetz und nicht in Ihren gewählten Quellen.';
}

/** Fundstelle mit Prüfstatus: ✓ belegt, ⚠ nicht belegt, sonst neutral. */
export default function CitationChip({ c, small = false }) {
  // Ältere Einträge (nur Text) weiter darstellen
  const cite = typeof c === 'string' ? { ref: c, status: 'ungeprueft' } : c;
  return (
    <span
      title={citationTitle(cite)}
      className={`inline-flex items-center gap-1 rounded-full font-medium ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'} ${
        STYLES[cite.status] ?? STYLES.ungeprueft
      }`}
    >
      {cite.status === 'belegt' && <span aria-label="belegt">✓</span>}
      {cite.status === 'unbelegt' && <span aria-label="nicht belegt">⚠</span>}
      {cite.ref}
    </span>
  );
}
