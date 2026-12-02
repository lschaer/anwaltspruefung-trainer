import { useEffect, useRef, useState } from 'react';
import { lipSync } from '../lib/lipSync.js';

const STATUS = {
  idle: 'Bereit',
  listening: 'Hört zu …',
  thinking: 'Überlegt …',
  talking: 'Spricht …',
};

const MOUTH_X = 120;
const MOUTH_Y = 151;

/** Mundform aus Öffnung (0..1) und Lächeln (0..1). */
function mouthPath(open, smile) {
  const w = 15 - open * 3 + smile * 2;
  const corner = MOUTH_Y - smile * 3.5;
  const upper = MOUTH_Y - 0.5 - open * 2.5 + smile * 0.8;
  const lower = MOUTH_Y + 1.5 + smile * 5 + open * 15;
  return `M${MOUTH_X - w} ${corner} Q${MOUTH_X} ${upper} ${MOUTH_X + w} ${corner} Q${MOUTH_X} ${lower} ${MOUTH_X - w} ${corner} Z`;
}

/**
 * Animierter Prüfungsexperte.
 * state: idle | listening | thinking | talking
 * expression: neutral | encouraging | probing
 */
export default function Avatar({ state = 'idle', expression = 'neutral' }) {
  const mouthRef = useRef(null);
  const teethRef = useRef(null);
  const clipRef = useRef(null);
  const [blink, setBlink] = useState(false);
  const live = useRef({ state, expression, open: 0, smile: 0.3 });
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
        viewBox="0 0 240 280"
        className={`avatar state-${state} expr-${expression} ${blink ? 'blink' : ''} w-full max-w-[340px] drop-shadow-xl`}
        role="img"
        aria-label={`Prüfungsexperte – ${STATUS[state]}`}
      >
        <defs>
          <radialGradient id="bg-glow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="var(--glow)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--glow)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f6d2b3" />
            <stop offset="100%" stopColor="#eab894" />
          </linearGradient>
          <linearGradient id="blazer" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#24324a" />
            <stop offset="100%" stopColor="#172033" />
          </linearGradient>
          <clipPath id="mouth-clip">
            <path ref={clipRef} d={mouthPath(0, 0.3)} />
          </clipPath>
        </defs>

        <circle cx="120" cy="125" r="118" fill="url(#bg-glow)" className="glow" />

        {/* Gedankenblase */}
        <g className="thought">
          <circle cx="178" cy="62" r="4" />
          <circle cx="190" cy="46" r="6" />
          <g className="thought-cloud">
            <ellipse cx="208" cy="22" rx="24" ry="16" />
            <text x="208" y="28" textAnchor="middle" className="thought-sign">§</text>
          </g>
        </g>

        {/* Zuhör-Wellen */}
        <g className="listen-waves" fill="none" strokeLinecap="round">
          <path d="M52 104 Q44 116 52 128" />
          <path d="M44 98 Q32 116 44 134" />
          <path d="M36 92 Q20 116 36 140" />
        </g>

        <g className="lean">
          <g className="figure">
            {/* Oberkörper */}
            <g className="body">
              <path d="M30 280 Q32 214 76 198 L120 192 L164 198 Q208 214 210 280 Z" fill="url(#blazer)" />
              <path d="M98 196 L120 238 L142 196 L130 190 L110 190 Z" fill="#f8fafc" />
              <path d="M114 202 L126 202 L129 214 L120 246 L111 214 Z" fill="#b91c1c" />
              <path d="M114 202 L126 202 L123 209 L117 209 Z" fill="#991b1b" />
              <path d="M76 198 L98 196 L118 252 L96 230 L104 222 Z" fill="#2f3f5c" />
              <path d="M164 198 L142 196 L122 252 L144 230 L136 222 Z" fill="#2f3f5c" />
              {/* Schweizerkreuz-Pin */}
              <g transform="translate(150 224)">
                <rect x="-6" y="-6" width="12" height="12" rx="2" fill="#d52b1e" />
                <path d="M-1.4 -4 h2.8 v2.6 h2.6 v2.8 h-2.6 v2.6 h-2.8 v-2.6 h-2.6 v-2.8 h2.6z" fill="#fff" />
              </g>
            </g>

            {/* Kopf */}
            <g className="expr-wrap">
              <g className="head-group">
                <rect x="106" y="160" width="28" height="30" rx="10" fill="#e5ad87" />
                <ellipse cx="70" cy="120" rx="8" ry="12" fill="#eab894" />
                <ellipse cx="170" cy="120" rx="8" ry="12" fill="#eab894" />
                <ellipse cx="120" cy="116" rx="50" ry="58" fill="url(#skin)" />

                {/* Haare (silbergrau) */}
                <path
                  d="M70 112 Q64 58 120 52 Q176 58 170 112 Q168 90 158 80 Q140 70 118 74 Q96 72 82 84 Q72 94 70 112 Z"
                  fill="#a8b0bc"
                />
                <path d="M82 84 Q100 62 132 66 Q112 70 100 80 Z" fill="#c3c9d2" />

                {/* Wangen */}
                <circle className="cheek" cx="90" cy="138" r="8" />
                <circle className="cheek" cx="150" cy="138" r="8" />

                {/* Augen */}
                <g className="eyes">
                  <ellipse className="eye-white" cx="100" cy="114" rx="8.5" ry="6.5" fill="#fff" />
                  <ellipse className="eye-white" cx="140" cy="114" rx="8.5" ry="6.5" fill="#fff" />
                  <g className="pupils">
                    <circle cx="100" cy="114" r="4.2" fill="#1f2937" />
                    <circle cx="140" cy="114" r="4.2" fill="#1f2937" />
                    <circle cx="101.6" cy="112.4" r="1.3" fill="#fff" />
                    <circle cx="141.6" cy="112.4" r="1.3" fill="#fff" />
                  </g>
                  <g className="lids" fill="#eab894">
                    <ellipse cx="100" cy="114" rx="9.5" ry="7.5" />
                    <ellipse cx="140" cy="114" rx="9.5" ry="7.5" />
                  </g>
                </g>

                {/* Brille */}
                <g fill="none" stroke="#334155" strokeWidth="2.6">
                  <rect x="84" y="102" width="32" height="24" rx="10" />
                  <rect x="124" y="102" width="32" height="24" rx="10" />
                  <path d="M116 112 Q120 109 124 112" />
                  <path d="M84 110 L72 107" />
                  <path d="M156 110 L168 107" />
                </g>

                {/* Augenbrauen */}
                <path className="brow brow-left" d="M88 95 Q100 88 112 94" />
                <path className="brow brow-right" d="M128 94 Q140 88 152 95" />

                {/* Nase */}
                <path d="M120 118 Q115 133 122 135" fill="none" stroke="#c98d68" strokeWidth="2.4" strokeLinecap="round" />

                {/* Mund */}
                <path ref={mouthRef} d={mouthPath(0, 0.3)} fill="#7f1d1d" stroke="#7f1d1d" strokeWidth="2.2" strokeLinejoin="round" />
                <rect ref={teethRef} x="110" y="148" width="20" height="4" rx="1.5" fill="#fff" opacity="0" clipPath="url(#mouth-clip)" />
              </g>
            </g>

            {/* Hand am Kinn (Nachdenken) */}
            <g className="hand">
              <path d="M200 282 Q196 220 160 186" fill="none" stroke="#24324a" strokeWidth="24" strokeLinecap="round" />
              <ellipse cx="150" cy="174" rx="15" ry="12" fill="#eab894" />
              <path d="M140 166 Q146 160 154 164" fill="none" stroke="#c98d68" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>
        </g>
      </svg>

      <div className="mt-2 flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300" aria-live="polite">
        <span className={`status-dot status-${state}`} />
        {STATUS[state]}
      </div>
    </div>
  );
}
