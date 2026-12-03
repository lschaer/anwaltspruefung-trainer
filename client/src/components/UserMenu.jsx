import { useEffect, useRef, useState } from 'react';

export const COFFEE_URL = 'https://buymeacoffee.com/luciusschaerer';

export const IconCoffee = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M17 8h1a4 4 0 0 1 0 8h-1" />
    <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
    <path d="M6 2v2M10 2v2M14 2v2" />
  </svg>
);

const MENU_W = 240;
const EDGE = 12;

/** Anzeigename aus Profil oder E-Mail ableiten: «lucius.schaerer@…» → «Lucius Schaerer». */
export function displayName(user) {
  const meta = user?.user_metadata ?? {};
  const fromMeta = meta.full_name || meta.name;
  if (fromMeta) return String(fromMeta);
  const local = String(user?.email ?? '').split('@')[0];
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

function initials(name) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] ?? '?').slice(0, 2).toUpperCase();
}

/** Rundes Kürzel oben rechts; Klick öffnet Menü mit Name, E-Mail und «Abmelden». */
export default function UserMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const btnRef = useRef(null);

  // Menü fix positionieren und immer im sichtbaren Bereich halten (Header bricht auf dem Handy um)
  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const vw = document.documentElement.clientWidth;
    const width = Math.min(MENU_W, vw - 2 * EDGE);
    const left = Math.min(Math.max(EDGE, r.right - width), vw - width - EDGE);
    setPos({ top: r.bottom + 8, left, width });
  };
  const name = displayName(user);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        ref={btnRef}
        onClick={() => {
          if (!open) place();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        title={name}
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold tracking-wide text-accent ring-1 ring-accent/15 transition hover:ring-accent/40 dark:bg-stone-800 dark:text-green-300 dark:ring-stone-700 ${
          open ? 'ring-2 ring-accent/50' : ''
        }`}
      >
        {initials(name)}
      </button>

      {open && pos && (
        <div
          role="menu"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className="fixed z-50 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800"
        >
          <div className="px-3 py-2.5">
            <div className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">{name}</div>
            <div className="truncate text-xs text-stone-500">{user?.email}</div>
          </div>
          <div className="my-1 h-px bg-stone-100 dark:bg-stone-800" />
          <a
            role="menuitem"
            href={COFFEE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <IconCoffee />
            Buy me a coffee
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            Abmelden
          </button>
        </div>
      )}
    </div>
  );
}
