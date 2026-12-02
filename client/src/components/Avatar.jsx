import { useEffect, useRef, useState } from 'react';
import { lipSync } from '../lib/lipSync.js';

const STATUS = {
  idle: 'Bereit',
  listening: 'Hört zu …',
  thinking: 'Überlegt …',
  talking: 'Spricht …',
};

// Blicksteuerung: Augenmitte (SVG-Koordinaten) und maximale Pupillenauslenkung
const EYES_X = 120;
const EYES_Y = 113;
const GAZE_MAX_X = 3.4;
const GAZE_MAX_Y = 2.6;
const MOUSE_IDLE_MS = 2500;

/** Eigenständige Blickziele je nach Zustand (Werte in -1..1). */
function autonomousTarget(state) {
  const r = (a, b) => a + Math.random() * (b - a);
  if (state === 'thinking') return { x: r(0.3, 1), y: r(-1, -0.6) }; // nach oben, überlegend
  if (state === 'listening') return Math.random() < 0.7 ? { x: r(-0.2, 0.2), y: r(0.1, 0.4) } : { x: r(-0.6, 0.6), y: r(-0.2, 0.4) };
  if (state === 'talking') return Math.random() < 0.6 ? { x: r(-0.15, 0.15), y: r(0, 0.25) } : { x: r(-0.7, 0.7), y: r(-0.3, 0.3) };
  return Math.random() < 0.35 ? { x: 0, y: 0 } : { x: r(-0.9, 0.9), y: r(-0.5, 0.5) };
}

const MOUTH_X = 120;
const MOUTH_Y = 141;

// Flache, reduzierte Farbpalette
const SKIN = '#f1c6a5';
const SKIN_SHADE = '#e2ad8a';
const HAIR = '#26262b';
const INK = '#18181b';
const COAT = '#b98a5e';
const COAT_SHADE = '#a6784f';

/** Mundform aus Öffnung (0..1) und Lächeln (0..1). */
function mouthPath(open, smile) {
  const w = 11 - open * 2.2 + smile * 2;
  const corner = MOUTH_Y - smile * 2.8;
  const upper = MOUTH_Y - 0.4 - open * 2 + smile * 0.6;
  const lower = MOUTH_Y + 1.2 + smile * 4.2 + open * 12;
  return `M${MOUTH_X - w} ${corner} Q${MOUTH_X} ${upper} ${MOUTH_X + w} ${corner} Q${MOUTH_X} ${lower} ${MOUTH_X - w} ${corner} Z`;
}

/**
 * Animierter Prüfungsexperte im flachen, minimalistischen Stil.
 * state: idle | listening | thinking | talking
 * expression: neutral | encouraging | probing
 */
export default function Avatar({ state = 'idle', expression = 'neutral' }) {
  const svgRef = useRef(null);
  const pupilsRef = useRef(null);
  const mouthRef = useRef(null);
  const teethRef = useRef(null);
  const clipRef = useRef(null);
  const [blink, setBlink] = useState(false);
  const live = useRef({ state, expression, open: 0, smile: 0.3 });
  // Blick: aktuelle Position, Ziel, Mausposition
  const gaze = useRef({ x: 0, y: 0, tx: 0, ty: 0, mouseX: 0, mouseY: 0, mouseAt: -Infinity, nextSaccade: 0 });

  // Mausbewegungen auf der ganzen Seite verfolgen (Touch/Stift ignorieren)
  useEffect(() => {
    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const g = gaze.current;
      g.mouseX = e.clientX;
      g.mouseY = e.clientY;
      g.mouseAt = performance.now();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  live.current.state = state;
  live.current.expression = expression;

  // Natürliches Blinzeln in zufälligen Abständen (gelegentlich doppelt)
  useEffect(() => {
    let t;
    const schedule = () => {
      t = setTimeout(
        () => {
          setBlink(true);
          setTimeout(() => setBlink(false), 140);
          if (Math.random() < 0.2) {
            setTimeout(() => setBlink(true), 300);
            setTimeout(() => setBlink(false), 440);
          }
          schedule();
        },
        2200 + Math.random() * 4200,
      );
    };
    schedule();
    return () => clearTimeout(t);
  }, []);

  // Mund-Animation (rAF, ohne React-Re-Render)
  useEffect(() => {
    let raf;
    const tick = (now) => {
      const s = live.current;
      const targetOpen = s.state === 'talking' ? lipSync.value(now) : 0;
      const targetSmile = s.expression === 'encouraging' ? 1 : s.expression === 'probing' ? 0 : s.state === 'listening' ? 0.45 : 0.3;
      // ── Blick ──
      const g = gaze.current;
      const svg = svgRef.current;
      if (svg && now - g.mouseAt < MOUSE_IDLE_MS) {
        // Maus folgen: Mausposition in SVG-Koordinaten umrechnen
        const rect = svg.getBoundingClientRect();
        const mx = ((g.mouseX - rect.left) / rect.width) * 240;
        const my = ((g.mouseY - rect.top) / rect.height) * 280;
        const dx = mx - EYES_X;
        const dy = my - EYES_Y;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, dist / 140); // nahe Maus → kleinere Auslenkung
        g.tx = (dx / dist) * reach;
        g.ty = (dy / dist) * reach;
        g.nextSaccade = now + 800 + Math.random() * 1200;
      } else if (now >= g.nextSaccade) {
        // Eigenständige Blicksprünge
        const t = autonomousTarget(s.state);
        g.tx = t.x;
        g.ty = t.y;
        g.nextSaccade = now + 1500 + Math.random() * 2500;
      }
      // Zeitbasierte Glättung (unabhängig von der Bildrate): ~90 % des Weges in ~150 ms
      const dt = Math.min(200, now - (g.last ?? now));
      g.last = now;
      const k = 1 - Math.exp(-dt / 65);
      g.x += (g.tx - g.x) * k;
      g.y += (g.ty - g.y) * k;
      pupilsRef.current?.setAttribute('transform', `translate(${(g.x * GAZE_MAX_X).toFixed(2)} ${(g.y * GAZE_MAX_Y).toFixed(2)})`);

      s.open += (targetOpen - s.open) * 0.45;
      s.smile += (targetSmile - s.smile) * 0.08;
      const d = mouthPath(s.open, s.smile);
      mouthRef.current?.setAttribute('d', d);
      clipRef.current?.setAttribute('d', d);
      if (teethRef.current) teethRef.current.style.opacity = String(Math.min(1, Math.max(0, (s.open - 0.25) * 2.5)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="flex flex-col items-center select-none">
      <svg
        ref={svgRef}
        viewBox="0 0 240 280"
        className={`avatar state-${state} expr-${expression} ${blink ? 'blink' : ''} w-full max-w-[340px]`}
        role="img"
        aria-label={`Prüfungsexperte – ${STATUS[state]}`}
      >
        <defs>
          <clipPath id="disc-clip">
            <circle cx="120" cy="150" r="108" />
          </clipPath>
          <clipPath id="mouth-clip">
            <path ref={clipRef} d={mouthPath(0, 0.3)} />
          </clipPath>
        </defs>

        {/* Status-Ring: pulsiert beim Zuhören und Sprechen */}
        <circle className="ring-pulse" cx="120" cy="150" r="108" />
        <circle className="disc" cx="120" cy="150" r="108" />
        <circle className="ring" cx="120" cy="150" r="114" />

        <g clipPath="url(#disc-clip)">
          <g className="lean">
            <g className="figure">
              {/* Oberkörper: Rollkragen + Blazer */}
              <g className="body">
                <path d="M14 300 Q18 212 72 196 L168 196 Q222 212 226 300 Z" fill={INK} />
                <path d="M14 300 Q18 212 72 196 L104 190 L118 262 L98 300 Z" fill={COAT} />
                <path d="M226 300 Q222 212 168 196 L136 190 L122 262 L142 300 Z" fill={COAT} />
                <path d="M104 190 L84 198 L100 220 L94 230 L118 262 Z" fill={COAT_SHADE} />
                <path d="M136 190 L156 198 L140 220 L146 230 L122 262 Z" fill={COAT_SHADE} />
                <rect x="100" y="164" width="40" height="34" rx="12" fill={INK} />
                {/* Schweizerkreuz-Pin */}
                <g transform="translate(160 232)">
                  <circle r="5.5" fill="#d52b1e" />
                  <path d="M-1 -3.2 h2 v2.2 h2.2 v2 h-2.2 v2.2 h-2 v-2.2 h-2.2 v-2 h2.2z" fill="#fff" />
                </g>
              </g>

              {/* Kopf */}
              <g className="expr-wrap">
                <g className="head-group">
                  <rect x="107" y="146" width="26" height="36" rx="9" fill={SKIN_SHADE} />
                  <ellipse cx="77" cy="116" rx="6" ry="9" fill={SKIN_SHADE} />
                  <ellipse cx="163" cy="116" rx="6" ry="9" fill={SKIN_SHADE} />
                  <path d="M78 104 Q78 62 120 60 Q162 62 162 104 L162 122 Q160 160 120 164 Q80 160 78 122 Z" fill={SKIN} />

                  {/* Haare: kurzer, moderner Schnitt mit Seitenscheitel */}
                  <path
                    d="M77 108 Q70 64 110 52 Q150 42 165 74 Q170 90 163 108 Q162 92 154 84 Q148 78 140 78 Q128 70 110 74 Q90 76 84 90 Q79 98 77 108 Z"
                    fill={HAIR}
                  />
                  <path d="M92 70 Q114 50 150 60 Q128 60 112 70 Z" fill="#3d3d45" />
                  {/* graue Schläfen */}
                  <path d="M77 108 Q76 96 82 88 Q83 98 86 106 Z" fill="#9ca3af" />
                  <path d="M163 108 Q164 96 158 88 Q157 98 154 106 Z" fill="#9ca3af" />

                  {/* Wangen */}
                  <circle className="cheek" cx="94" cy="132" r="7" />
                  <circle className="cheek" cx="146" cy="132" r="7" />

                  {/* Augen (Punkte) */}
                  <g className="pupils" ref={pupilsRef}>
                    <ellipse cx="102" cy="113" rx="3.6" ry="4.3" fill={INK} />
                    <ellipse cx="138" cy="113" rx="3.6" ry="4.3" fill={INK} />
                    <circle cx="103.3" cy="111.4" r="1.1" fill="#fff" />
                    <circle cx="139.3" cy="111.4" r="1.1" fill="#fff" />
                  </g>
                  <g className="lids" fill={SKIN}>
                    <ellipse cx="102" cy="113" rx="7.6" ry="7.4" />
                    <ellipse cx="138" cy="113" rx="7.6" ry="7.4" />
                  </g>

                  {/* Brille: dünne, runde Fassung */}
                  <g fill="none" stroke={INK} strokeWidth="2">
                    <circle cx="102" cy="113" r="13" fill="#ffffff" fillOpacity="0.12" />
                    <circle cx="138" cy="113" r="13" fill="#ffffff" fillOpacity="0.12" />
                    <path d="M115 112 Q120 108.5 125 112" />
                    <path d="M89 110 L79 108" />
                    <path d="M151 110 L161 108" />
                  </g>

                  {/* Augenbrauen */}
                  <path className="brow brow-left" d="M92 94 Q102 89 112 93" />
                  <path className="brow brow-right" d="M128 93 Q138 89 148 94" />

                  {/* Nase */}
                  <path d="M121 116 Q117 126 122 127.5" fill="none" stroke={SKIN_SHADE} strokeWidth="2.2" strokeLinecap="round" />

                  {/* Mund */}
                  <path ref={mouthRef} d={mouthPath(0, 0.3)} fill="#5b1f1f" stroke="#5b1f1f" strokeWidth="1.8" strokeLinejoin="round" />
                  <rect ref={teethRef} x="111" y="138.5" width="18" height="3.6" rx="1.4" fill="#fff" opacity="0" clipPath="url(#mouth-clip)" />
                </g>
              </g>

              {/* Hand am Kinn (Nachdenken) */}
              <g className="hand">
                <path d="M196 300 Q192 222 156 182" fill="none" stroke={COAT} strokeWidth="22" strokeLinecap="round" />
                <ellipse cx="146" cy="168" rx="13" ry="10.5" fill={SKIN} />
                <path d="M137 161 Q143 156 150 159" fill="none" stroke={SKIN_SHADE} strokeWidth="1.8" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </g>

        {/* Gedanken-Chip */}
        <g className="thought">
          <circle cx="178" cy="62" r="3" />
          <circle cx="188" cy="50" r="4.5" />
          <g className="thought-cloud">
            <rect x="186" y="14" width="44" height="26" rx="13" />
            <text x="208" y="32" textAnchor="middle" className="thought-sign">§</text>
          </g>
        </g>
      </svg>

      <div className="mt-3 flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-300" aria-live="polite">
        <span className={`status-dot status-${state}`} />
        {STATUS[state]}
      </div>
    </div>
  );
}
