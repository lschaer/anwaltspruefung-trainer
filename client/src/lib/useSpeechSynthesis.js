import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeForSpeech } from './ttsNormalizer.js';
import { lipSync } from './lipSync.js';
import { api } from './api.js';
import { isIOS } from './audioSession.js';

// Safari/iOS verschluckt Utterances, die direkt nach cancel() gestartet werden
const AFTER_CANCEL_MS = isIOS ? 150 : 0;

const STORAGE_VOICE = 'ap.voice3'; // neu, damit die Azure-Stimme einmalig als Standard greift
const STORAGE_RATE = 'ap.rate';
const NATURAL_HINTS = /(natural|neural|premium|enhanced|erweitert|online|google|siri)/i;
// Spass- und Roboterstimmen (macOS Eloquence & Effekte) – klingen unnatürlich
const NOVELTY = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;

// Neuronale Azure-Stimmen (Anzeige-Namen)
const CLOUD_LABELS = {
  'de-DE-Florian:DragonHDLatestNeural': 'Florian HD (neuronal)',
  'de-DE-FlorianMultilingualNeural': 'Florian (neuronal)',
  'de-DE-ConradNeural': 'Conrad (neuronal)',
  'de-DE-KillianNeural': 'Killian (neuronal)',
};
// Kurzes stilles WAV zum «Entsperren» der Audio-Wiedergabe im Klick-Kontext
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

function readStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignorieren */
  }
}

function rankVoice(v) {
  let score = 0;
  const lang = v.lang.toLowerCase();
  if (lang === 'de-ch') score += 40;
  else if (lang === 'de-de') score += 30;
  else if (lang.startsWith('de')) score += 20;
  if (NATURAL_HINTS.test(v.name)) score += 50; // Qualität vor Dialekt
  if (v.localService) score += 2; // lokale Stimmen liefern Wortgrenzen für Lippensync
  return score;
}

/** Text in Sätze teilen (Chrome bricht lange Utterances sonst nach ~15 s ab). */
function splitSentences(text) {
  const parts = text.match(/[^.!?…]+[.!?…]+["»“]?\s*|[^.!?…]+$/g) ?? [text];
  const chunks = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + p).length > 220 && buf) {
      chunks.push(buf.trim());
      buf = p;
    } else buf += p;
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

/**
 * Sprachausgabe: neuronale Cloud-Stimme (Azure, falls eingerichtet) oder Browser-Stimme.
 * cloudVoices: vom Server gemeldete Azure-Stimmen (leer = nicht eingerichtet).
 */
export function useSpeechSynthesis({ cloudVoices = [] } = {}) {
  const [browserVoices, setBrowserVoices] = useState([]);
  const [voiceURI, setVoiceURIState] = useState(() => readStorage(STORAGE_VOICE, ''));
  const [rate, setRateState] = useState(() => Number(readStorage(STORAGE_RATE, '1')) || 1);
  const [speaking, setSpeaking] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const queueRef = useRef([]); // Referenzen halten (Chrome-GC-Bug)
  const tokenRef = useRef(0);
  const audioRef = useRef(null);
  const urlRef = useRef(null);
  const realSpeechRef = useRef(false); // eigene (hörbare) Utterances in der Warteschlange
  const lastCancelRef = useRef(0);

  useEffect(() => {
    if (!synth) return;
    const load = () => {
      const german = synth
        .getVoices()
        .filter((v) => v.lang?.toLowerCase().startsWith('de') && !NOVELTY.test(v.name))
        .sort((a, b) => rankVoice(b) - rankVoice(a) || a.name.localeCompare(b.name));
      setBrowserVoices(german);
    };
    load();
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);

  const cloudKey = cloudVoices.join(',');
  const voices = useMemo(
    () => [
      ...cloudVoices.map((id) => ({ voiceURI: `azure:${id}`, name: CLOUD_LABELS[id] ?? id, lang: 'de-DE', cloud: true, id })),
      ...browserVoices,
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloudKey, browserVoices],
  );

  const supported = Boolean(synth) || cloudVoices.length > 0;
  const voice = voices.find((v) => v.voiceURI === voiceURI) ?? voices[0] ?? null;
  const hasNaturalVoice = cloudVoices.length > 0 || browserVoices.some((v) => NATURAL_HINTS.test(v.name));

  const setVoiceURI = useCallback((uri) => {
    setVoiceURIState(uri);
    writeStorage(STORAGE_VOICE, uri);
  }, []);
  const setRate = useCallback((r) => {
    setRateState(r);
    writeStorage(STORAGE_RATE, String(r));
  }, []);

  const getAudio = () => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = 'auto';
      audioRef.current = a;
    }
    return audioRef.current;
  };

  /** Im Klick-Kontext aufrufen: erlaubt spätere Wiedergabe ohne erneute Nutzeraktion (Autoplay-Regeln). */
  const unlock = useCallback(() => {
    try {
      // iOS ignoriert leere Utterances – ein stummes Leerzeichen schaltet die Ausgabe zuverlässig frei
      if (synth && !synth.speaking && !synth.pending) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'de-CH';
        synth.speak(u);
      }
    } catch {
      /* ignorieren */
    }
    if (cloudVoices.length) {
      const a = getAudio();
      lipSync.connectAudio(a);
      if (a.paused && !urlRef.current) {
        a.src = SILENT_WAV;
        a.play().catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudKey]);

  const releaseUrl = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  };

  const cancel = useCallback(() => {
    tokenRef.current++;
    queueRef.current = [];
    // Nur echte Ausgabe abbrechen – nicht das stumme Freischalt-Leerzeichen (iOS verschluckt sonst den nächsten Satz)
    if (synth && realSpeechRef.current) {
      synth.cancel();
      lastCancelRef.current = performance.now();
    }
    realSpeechRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = audioRef.current.onerror = null;
    }
    releaseUrl();
    lipSync.stop();
    setSpeaking(false);
    setPreparing(false);
  }, []);

  /** Browser-Stimme (SpeechSynthesis), satzweise. */
  const speakBrowser = (text, bVoice, token, resolve, onStart) => {
    if (!synth) return resolve(false);
    // cancel() lief bereits in speak(); direkt danach sprechen verschluckt iOS → kurz warten
    const delay = Math.max(0, lastCancelRef.current + AFTER_CANCEL_MS - performance.now());
    const chunks = splitSentences(text);
    let started = false;
    const finish = (completed) => {
      if (token !== tokenRef.current) return resolve(false);
      queueRef.current = [];
      realSpeechRef.current = false;
      lipSync.stop();
      setSpeaking(false);
      resolve(completed);
    };
    queueRef.current = chunks.map((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = bVoice?.lang || 'de-CH';
      if (bVoice) u.voice = bVoice;
      u.rate = rate;
      u.pitch = 1;
      u.onstart = () => {
        if (token !== tokenRef.current) return;
        if (!started) {
          started = true;
          lipSync.start(rate);
          setSpeaking(true);
          onStart?.();
        }
      };
      u.onboundary = (e) => {
        if (token !== tokenRef.current || e.name === 'sentence') return;
        const len = e.charLength || (chunk.slice(e.charIndex).match(/^[\p{L}\d-]+/u)?.[0].length ?? 0);
        lipSync.word(chunk.substr(e.charIndex, len));
      };
      u.onend = () => i === chunks.length - 1 && finish(true);
      u.onerror = (e) => {
        if (e.error !== 'interrupted' && e.error !== 'canceled') console.warn('TTS-Fehler:', e.error);
        finish(false);
      };
      return u;
    });
    const run = () => {
      if (token !== tokenRef.current) return resolve(false);
      realSpeechRef.current = true;
      queueRef.current.forEach((u) => synth.speak(u));
      if (synth.paused) synth.resume(); // Chrome hängt gelegentlich im "paused"-Zustand
    };
    if (delay) setTimeout(run, delay);
    else run();
  };

  /** Spricht den Text (nach Normalisierung). Promise löst beim Ende auf (true = vollständig gesprochen). */
  const speak = useCallback(
    (text, { onStart } = {}) =>
      new Promise((resolve) => {
        if (!text) return resolve(false);
        cancel();
        const token = tokenRef.current;
        const spoken = normalizeForSpeech(text);
        const fallbackVoice = browserVoices[0] ?? null;

        if (!voice?.cloud) return speakBrowser(spoken, voice, token, resolve, onStart);

        // Neuronale Cloud-Stimme
        setPreparing(true);
        api
          .tts(spoken, voice.id, rate)
          .then((blob) => {
            if (token !== tokenRef.current) return resolve(false);
            const a = getAudio();
            lipSync.connectAudio(a);
            releaseUrl();
            urlRef.current = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob], { type: 'audio/mpeg' }));
            a.src = urlRef.current;
            const finish = (completed) => {
              if (token !== tokenRef.current) return resolve(false);
              a.onended = a.onerror = null;
              releaseUrl();
              lipSync.stop();
              setSpeaking(false);
              resolve(completed);
            };
            a.onended = () => finish(true);
            a.onerror = () => finish(false);
            return a.play().then(() => {
              if (token !== tokenRef.current) return;
              setPreparing(false);
              lipSync.start(rate, { audio: true });
              setSpeaking(true);
              onStart?.();
            });
          })
          .catch((err) => {
            if (token !== tokenRef.current) return resolve(false);
            console.warn('Cloud-Stimme nicht verfügbar, nutze Browser-Stimme:', err?.message ?? err);
            setPreparing(false);
            speakBrowser(spoken, fallbackVoice, token, resolve, onStart);
          });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [voice, rate, browserVoices, cancel],
  );

  useEffect(
    () => () => {
      synth?.cancel();
      audioRef.current?.pause();
    },
    [],
  );

  return {
    supported,
    voices,
    voice,
    hasNaturalVoice,
    setVoiceURI,
    rate,
    setRate,
    speak,
    cancel,
    unlock,
    speaking,
    preparing,
  };
}
