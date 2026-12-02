import { useCallback, useEffect, useRef, useState } from 'react';
import { setAudioSession } from './audioSession.js';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
const LANGS = ['de-CH', 'de-DE'];
const SILENCE_MS = 2500; // Freisprechmodus: Antwort nach dieser Pause automatisch senden

const ERRORS = {
  'not-allowed': 'Mikrofonzugriff verweigert. Bitte im Browser erlauben.',
  'service-not-allowed': 'Spracherkennung ist in diesem Browser nicht erlaubt.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Netzwerkfehler bei der Spracherkennung.',
};

/**
 * Spracherkennung auf Deutsch (de-CH mit Fallback auf de-DE).
 * mode "ptt": läuft, bis stop() aufgerufen wird (Push-to-Talk).
 * mode "auto": stoppt nach SILENCE_MS Stille automatisch (Freisprechmodus).
 * onFinal(text) wird mit dem gesamten erkannten Text aufgerufen.
 */
export function useSpeechRecognition({ onFinal }) {
  const supported = Boolean(SR);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [lang, setLang] = useState(LANGS[0]);

  const recRef = useRef(null);
  const langIdx = useRef(0);
  const finalText = useRef('');
  const lastInterim = useRef('');
  const cancelled = useRef(false);
  const restart = useRef(null);
  const silenceTimer = useRef(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const clearSilence = () => clearTimeout(silenceTimer.current);

  const start = useCallback((mode = 'ptt') => {
    if (!SR) return;
    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {
        /* ignorieren */
      }
    }
    setError('');
    cancelled.current = false;
    finalText.current = '';
    lastInterim.current = '';
    setInterim('');

    setAudioSession('auto'); // iOS: Mikrofon braucht die Aufnahme-Sitzung
    const rec = new SR();
    rec.lang = LANGS[langIdx.current];
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText.current += t.trim() + ' ';
        else live += t;
      }
      lastInterim.current = live;
      setInterim((finalText.current + live).trim());
      if (mode === 'auto') {
        clearSilence();
        silenceTimer.current = setTimeout(() => rec.stop(), SILENCE_MS);
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'language-not-supported' && langIdx.current < LANGS.length - 1) {
        langIdx.current += 1;
        setLang(LANGS[langIdx.current]);
        restart.current = mode;
        return;
      }
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setError(ERRORS[e.error] ?? `Spracherkennungsfehler: ${e.error}`);
    };

    rec.onend = () => {
      clearSilence();
      setAudioSession('playback'); // iOS: Ausgabe zurück auf den Lautsprecher
      if (recRef.current === rec) recRef.current = null;
      if (restart.current) {
        const m = restart.current;
        restart.current = null;
        start(m);
        return;
      }
      setListening(false);
      const text = (finalText.current + lastInterim.current).trim();
      finalText.current = '';
      lastInterim.current = '';
      setInterim('');
      if (!cancelled.current && text) onFinalRef.current?.(text);
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
      setLang(LANGS[langIdx.current]);
    } catch (err) {
      setError(`Spracherkennung konnte nicht gestartet werden: ${err.message}`);
    }
  }, []);

  /** Beenden und erkannten Text senden. */
  const stop = useCallback(() => {
    clearSilence();
    recRef.current?.stop();
  }, []);

  /** Abbrechen ohne zu senden. */
  const cancel = useCallback(() => {
    clearSilence();
    cancelled.current = true;
    restart.current = null;
    recRef.current?.abort();
    setListening(false);
    setInterim('');
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, interim, error, lang, start, stop, cancel };
}
