// Lippensynchronisation für SpeechSynthesis.
//
// Die Web Speech API liefert keinen Audio-Stream (daher kein AnalyserNode möglich).
// Stattdessen: An jeder Wortgrenze (onboundary) werden Silben geschätzt und als
// Mund-Öffnungsimpulse eingeplant. Stimmen ohne Boundary-Events (z. B. Google-Netzstimmen
// in Chrome) erhalten eine prozedurale, silbenähnliche Mundbewegung.
//
// Für eine künftige Audio-Datei/Stream-Ausgabe kann attachAudio() einen AnalyserNode nutzen.

const SYLLABLE_MS = 165;
const BOUNDARY_GRACE_MS = 700;

let speaking = false;
let rate = 1;
let startedAt = 0;
let boundarySeen = false;
let pulses = [];
let analyser = null;
let analyserBuf = null;

function countSyllables(word) {
  const m = word.toLowerCase().match(/[aeiouyäöü]+/g);
  return Math.min(6, Math.max(1, m ? m.length : 1));
}

export const lipSync = {
  start(speechRate = 1) {
    speaking = true;
    rate = speechRate || 1;
    startedAt = performance.now();
    boundarySeen = false;
    pulses = [];
  },

  stop() {
    speaking = false;
    pulses = [];
  },

  /** Bei SpeechSynthesisUtterance.onboundary aufrufen. */
  word(word) {
    if (!speaking || !word) return;
    const now = performance.now();
    boundarySeen = true;
    // noch nicht begonnene Impulse des vorherigen Wortes verwerfen
    pulses = pulses.filter((p) => p.start <= now && p.start + p.dur > now);
    const n = countSyllables(word);
    const d = SYLLABLE_MS / rate;
    for (let i = 0; i < n; i++) {
      pulses.push({ start: now + i * d, dur: d * 0.85, amp: 0.5 + Math.random() * 0.5 });
    }
    // Satzzeichen-Pause: kurzes Schliessen am Wortende entsteht automatisch
  },

  /** Optional: echte Audioquelle (z. B. <audio> eines Server-TTS) per AnalyserNode auswerten. */
  attachAudio(mediaElement) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const src = ctx.createMediaElementSource(mediaElement);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyserBuf = new Uint8Array(analyser.fftSize);
    src.connect(analyser);
    analyser.connect(ctx.destination);
  },

  detachAudio() {
    analyser = null;
    analyserBuf = null;
  },

  /** Mund-Öffnung 0..1 zum Zeitpunkt now (performance.now()). */
  value(now) {
    if (analyser) {
      analyser.getByteTimeDomainData(analyserBuf);
      let sum = 0;
      for (let i = 0; i < analyserBuf.length; i++) {
        const v = (analyserBuf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / analyserBuf.length) * 5);
    }
    if (!speaking) return 0;

    if (!boundarySeen && now - startedAt > BOUNDARY_GRACE_MS) {
      // Prozedurales "Plappern" für Stimmen ohne Boundary-Events
      const syll = Math.max(0, Math.sin(now / (SYLLABLE_MS / rate / Math.PI)));
      const phrase = 0.55 + 0.45 * Math.sin(now / 520) * Math.sin(now / 1370);
      return Math.min(1, syll * Math.max(0.15, phrase));
    }

    let v = 0;
    for (const p of pulses) {
      const t = now - p.start;
      if (t >= 0 && t <= p.dur) v = Math.max(v, p.amp * Math.sin((Math.PI * t) / p.dur));
    }
    if (pulses.length > 40) pulses = pulses.filter((p) => p.start + p.dur > now);
    return v;
  },
};
