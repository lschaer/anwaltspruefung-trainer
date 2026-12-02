
// ── Icons (Stroke-Stil) ──
const svgProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
export const IconMic = () => (
  <svg {...svgProps} className="h-5 w-5">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
export const IconReplay = () => (
  <svg {...svgProps} className="h-[18px] w-[18px]">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);
export const IconStop = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
  </svg>
);
export const IconSend = () => (
  <svg {...svgProps} className="h-4 w-4">
    <path d="M12 19V5M5 12l7-7 7 7" />
  </svg>
);
export const Equalizer = () => (
  <span className="eq" aria-hidden>
    <span />
    <span />
    <span />
    <span />
  </span>
);
export const Spinner = () => <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />;

/** Pill-Button «Halten zum Sprechen» mit eigenen Icons für Bereit / Hört zu / Überlegt. */
export function TalkButton({ listening, waiting, disabled, onPressStart, onPressEnd }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        // Finger bleibt «am Knopf», auch wenn er leicht verrutscht (Touch)
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignorieren */
        }
        onPressStart?.();
      }}
      onPointerUp={onPressEnd}
      onPointerCancel={onPressEnd}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onPressEnd?.()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      disabled={disabled}
      style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
      className={`group flex h-14 w-[296px] touch-none items-center gap-3 rounded-full py-2 pr-4 pl-2 text-white transition-all duration-300 select-none disabled:cursor-not-allowed ${
        listening
          ? 'scale-[1.04] bg-teal-600 shadow-[0_10px_30px_-8px_rgba(13,148,136,0.7)]'
          : waiting
            ? 'bg-stone-400 dark:bg-stone-700'
            : 'bg-accent shadow-[0_10px_30px_-10px_rgba(22,101,52,0.7)] hover:-translate-y-0.5 hover:bg-accent-dark active:translate-y-0 disabled:opacity-50'
      }`}
      aria-label={listening ? 'Hört zu – loslassen zum Senden' : 'Sprechen (gedrückt halten oder Leertaste)'}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15">
        {listening ? <Equalizer /> : waiting ? <Spinner /> : <IconMic />}
      </span>
      <span className="flex flex-1 items-center justify-between gap-3 text-sm font-semibold whitespace-nowrap">
        {listening ? 'Hört zu …' : waiting ? 'Überlegt …' : 'Halten zum Sprechen'}
        {!listening && !waiting && (
          <kbd className="hidden rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[10px] font-medium tracking-wide text-white/90 sm:inline">
            Leertaste
          </kbd>
        )}
      </span>
    </button>
  );
}
