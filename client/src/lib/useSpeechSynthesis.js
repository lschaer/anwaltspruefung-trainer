import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeForSpeech } from './ttsNormalizer.js';
import { lipSync } from './lipSync.js';

const STORAGE_VOICE = 'ap.voiceURI';
const STORAGE_RATE = 'ap.rate';
const NATURAL_HINTS = /(natural|neural|premium|enhanced|erweitert|online|google|siri)/i;
// Spass- und Roboterstimmen (macOS Eloquence & Effekte) – klingen unnatürlich
const NOVELTY = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;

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

export function useSpeechSynthesis() {
  const supported = Boolean(synth);
  const [voices, setVoices] = useState([]);
  const [voiceURI, setVoiceURIState] = useState(() => readStorage(STORAGE_VOICE, ''));
  const [rate, setRateState] = useState(() => Number(readStorage(STORAGE_RATE, '1')) || 1);
  const [speaking, setSpeaking] = useState(false);
  const queueRef = useRef([]); // Referenzen halten (Chrome-GC-Bug)
  const tokenRef = useRef(0);

  useEffect(() => {
    if (!synth) return;
    const load = () => {
      const german = synth
        .getVoices()
        .filter((v) => v.lang?.toLowerCase().startsWith('de') && !NOVELTY.test(v.name))
        .sort((a, b) => rankVoice(b) - rankVoice(a) || a.name.localeCompare(b.name));
      setVoices(german);
    };
    load();
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);

  const voice = voices.find((v) => v.voiceURI === voiceURI) ?? voices[0] ?? null;
  const hasNaturalVoice = voices.some((v) => NATURAL_HINTS.test(v.name));

  const setVoiceURI = useCallback((uri) => {
    setVoiceURIState(uri);
    writeStorage(STORAGE_VOICE, uri);
  }, []);
  const setRate = useCallback((r) => {
    setRateState(r);
    writeStorage(STORAGE_RATE, String(r));
  }, []);

  const cancel = useCallback(() => {
    tokenRef.current++;
    queueRef.current = [];
    synth?.cancel();
    lipSync.stop();
    setSpeaking(false);
  }, []);

  /** Spricht den Text (nach Normalisierung). Gibt ein Promise zurück, das beim Ende auflöst. */
  const speak = useCallback(
    (text, { onStart } = {}) =>
      new Promise((resolve) => {
        if (!synth || !text) return resolve(false);
        synth.cancel();
        const token = ++tokenRef.current;
        const chunks = splitSentences(normalizeForSpeech(text));
        let started = false;

        const finish = (completed) => {
          if (token !== tokenRef.current) return resolve(false);
          queueRef.current = [];
          lipSync.stop();
          setSpeaking(false);
          resolve(completed);
        };

        queueRef.current = chunks.map((chunk, i) => {
          const u = new SpeechSynthesisUtterance(chunk);
          u.lang = voice?.lang || 'de-CH';
          if (voice) u.voice = voice;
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
        queueRef.current.forEach((u) => synth.speak(u));
        // Chrome: gelegentlich hängt die Engine im "paused"-Zustand
        if (synth.paused) synth.resume();
      }),
    [voice, rate],
  );

  useEffect(() => () => synth?.cancel(), []);

  return { supported, voices, voice, hasNaturalVoice, setVoiceURI, rate, setRate, speak, cancel, speaking };
}
