import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Avatar from './components/Avatar.jsx';
import SetupScreen from './components/SetupScreen.jsx';
import Transcript from './components/Transcript.jsx';
import ReferenceCard from './components/ReferenceCard.jsx';
import DebriefModal from './components/DebriefModal.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import { TalkButton, IconReplay, IconStop, IconSend } from './components/Controls.jsx';
import { api } from './lib/api.js';
import { supabase, supabaseConfigured, needsPasswordFromLink } from './lib/supabase.js';
import { useSpeechSynthesis } from './lib/useSpeechSynthesis.js';
import { useSpeechRecognition } from './lib/useSpeechRecognition.js';

const MODE_LABEL = {
  kurzfall: 'Kurzfälle',
  drill: 'Normen- & Schemata-Drill',
  notizen: 'Eigene Notizen',
};

const VOICE_TEST = 'Grüezi. Prüfen Sie bitte Art. 41 Abs. 1 OR bzw. Art. 97 OR i.V.m. Art. 8 ZGB.';

const now = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
let nextId = 1;


function readFlag(key) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [authSession, setAuthSession] = useState(undefined); // undefined = lädt, null = abgemeldet
  const [recovery, setRecovery] = useState(needsPasswordFromLink);
  const [phase, setPhase] = useState('setup');
  const [health, setHealth] = useState(null);
  const [starting, setStarting] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [mode, setMode] = useState(null);
  const [entries, setEntries] = useState([]);
  const [latest, setLatest] = useState(null);
  const [expression, setExpression] = useState('neutral');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [handsFree, setHandsFree] = useState(() => readFlag('ap.handsFree'));
  const [debrief, setDebrief] = useState({ open: false, loading: false, error: '', data: null });

  const tts = useSpeechSynthesis({ cloudVoices: health?.cloudVoices });

  // Refs für asynchrone Callbacks
  const sessionRef = useRef(null);
  const handsFreeRef = useRef(handsFree);
  const blockedRef = useRef(false); // Modal offen / nicht in Prüfung
  const pressRef = useRef(false);
  sessionRef.current = sessionId;
  handsFreeRef.current = handsFree;
  blockedRef.current = phase !== 'exam' || debrief.open;

  const addEntry = (e) => setEntries((list) => [...list, { id: nextId++, time: now(), ...e }]);

  const sendAnswerRef = useRef(null);
  const rec = useSpeechRecognition({ onFinal: (text) => sendAnswerRef.current?.(text) });
  const listeningRef = useRef(false);
  listeningRef.current = rec.listening;

  // Login-Status (Supabase Auth)
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setAuthSession(data.session ?? null);
      if (!data.session) setRecovery(false); // abgelaufener oder ungültiger Link → normale Anmeldung
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setAuthSession(session ?? null);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = authSession?.user?.id;
  useEffect(() => {
    if (!userId) return;
    api.health().then(setHealth).catch(() => setHealth({ ok: false, hasKey: true }));
  }, [userId]);

  const handleReply = useCallback(
    async (reply) => {
      addEntry({ role: 'examiner', text: reply.spokenText, legalNotes: reply.legalNotes, citations: reply.citations });
      setLatest(reply);
      setExpression(reply.expression);
      const completed = await tts.speak(reply.spokenText);
      if ((completed || !tts.supported) && handsFreeRef.current && !blockedRef.current && rec.supported) {
        rec.start('auto');
      }
    },
    [tts, rec],
  );

  const sendAnswer = useCallback(
    async (text) => {
      const id = sessionRef.current;
      if (!id || !text.trim()) return;
      addEntry({ role: 'candidate', text: text.trim() });
      setWaiting(true);
      setExpression('neutral');
      setError('');
      try {
        const { reply } = await api.answer(id, text.trim());
        if (sessionRef.current !== id) return;
        setWaiting(false);
        handleReply(reply);
      } catch (e) {
        setWaiting(false);
        setError(e.message);
      }
    },
    [handleReply],
  );
  sendAnswerRef.current = sendAnswer;

  const startExam = async ({ mode: m, area, notes }) => {
    setStarting(true);
    setError('');
    // Sprachausgabe im Klick-Kontext "entsperren" (Safari/Chrome Autoplay-Regeln)
    tts.unlock();
    try {
      const { sessionId: id, reply } = await api.start({
        mode: m,
        area,
        notes: notes ? { name: notes.name, type: notes.type, data: notes.data } : undefined,
      });
      setSessionId(id);
      sessionRef.current = id;
      setMode(m);
      setEntries([]);
      setLatest(null);
      setPhase('exam');
      blockedRef.current = false;
      handleReply(reply);
    } catch (e) {
      setError(e.message);
    } finally {
      setStarting(false);
    }
  };

  const resetToSetup = () => {
    tts.cancel();
    rec.cancel();
    if (sessionId) api.end(sessionId);
    setSessionId(null);
    sessionRef.current = null;
    setEntries([]);
    setLatest(null);
    setExpression('neutral');
    setWaiting(false);
    setDebrief({ open: false, loading: false, error: '', data: null });
    setPhase('setup');
  };

  const signOut = async () => {
    resetToSetup();
    await supabase?.auth.signOut();
  };

  const runDebrief = async () => {
    tts.cancel();
    rec.cancel();
    setDebrief({ open: true, loading: true, error: '', data: null });
    try {
      const { debrief: data } = await api.debrief(sessionId);
      setDebrief({ open: true, loading: false, error: '', data });
    } catch (e) {
      setDebrief({ open: true, loading: false, error: e.message, data: null });
    }
  };

  // ── Push-to-Talk ──
  const pressStart = useCallback(() => {
    if (blockedRef.current || waiting || !rec.supported) return;
    if (listeningRef.current) {
      // Freisprechmodus läuft bereits → Klick beendet & sendet
      rec.stop();
      return;
    }
    tts.cancel(); // Unterbrechen erlaubt
    tts.unlock();
    pressRef.current = true;
    rec.start('ptt');
  }, [waiting, rec, tts]);

  const pressEnd = useCallback(() => {
    if (!pressRef.current) return;
    pressRef.current = false;
    rec.stop();
  }, [rec]);

  useEffect(() => {
    const isField = (el) => el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
    const down = (e) => {
      if (e.code !== 'Space' || isField(e.target) || blockedRef.current) return;
      e.preventDefault();
      if (!e.repeat) pressStart();
    };
    const up = (e) => {
      if (e.code !== 'Space' || isField(e.target)) return;
      e.preventDefault();
      pressEnd();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [pressStart, pressEnd]);

  const toggleHandsFree = () => {
    const next = !handsFree;
    setHandsFree(next);
    try {
      localStorage.setItem('ap.handsFree', next ? '1' : '0');
    } catch {
      /* ignorieren */
    }
    if (next && phase === 'exam' && !waiting && !tts.speaking && !rec.listening && rec.supported) rec.start('auto');
    if (!next && rec.listening && !pressRef.current) rec.cancel();
  };

  const submitTyped = (e) => {
    e.preventDefault();
    if (!typed.trim() || waiting) return;
    tts.cancel();
    rec.cancel();
    sendAnswer(typed);
    setTyped('');
  };

  const avatarState = waiting || starting || tts.preparing ? 'thinking' : tts.speaking ? 'talking' : rec.listening ? 'listening' : 'idle';

  const allCitations = useMemo(
    () => [...new Set(entries.flatMap((e) => e.citations ?? []))],
    [entries],
  );
  const lastExaminer = [...entries].reverse().find((e) => e.role === 'examiner');
  const shownError = error || rec.error;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Kopfzeile */}
      <header className="sticky top-0 z-40 bg-sand/75 backdrop-blur-md dark:bg-stone-950/75">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 32 32" className="h-6 w-6 shrink-0" aria-hidden>
              <circle cx="16" cy="16" r="16" fill="#166534" />
              <text x="16" y="22" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="700" fontFamily="Inter, system-ui, sans-serif">§</text>
            </svg>
            <h1 className="text-[15px] font-semibold tracking-tight">
              Anwaltsprüfung
              <span className="font-normal text-stone-400 dark:text-stone-500"> / mündlich</span>
            </h1>
            {phase === 'exam' && authSession && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-stone-600 ring-1 ring-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:ring-stone-800">
                {MODE_LABEL[mode]}
              </span>
            )}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {tts.supported && authSession && !recovery && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="voice" className="sr-only">
                  Stimme
                </label>
                <select
                  id="voice"
                  value={tts.voice?.voiceURI ?? ''}
                  onChange={(e) => tts.setVoiceURI(e.target.value)}
                  className="max-w-[190px] rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800"
                  title="Deutsche Systemstimme wählen"
                >
                  {tts.voices.length === 0 && <option value="">Keine deutsche Stimme gefunden</option>}
                  {tts.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <select
                  value={tts.rate}
                  onChange={(e) => tts.setRate(Number(e.target.value))}
                  className="rounded-lg border border-stone-300 bg-white px-1.5 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800"
                  title="Sprechtempo"
                  aria-label="Sprechtempo"
                >
                  {[0.85, 0.95, 1, 1.1, 1.2, 1.3].map((r) => (
                    <option key={r} value={r}>
                      {r.toFixed(2).replace(/0$/, '')}×
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (tts.speaking || tts.preparing) return tts.cancel();
                    tts.unlock();
                    tts.speak(VOICE_TEST);
                  }}
                  className="rounded-lg border border-stone-300 px-2 py-1.5 text-sm hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                  title="Stimme probehören"
                >
                  {(tts.speaking || tts.preparing) && phase !== 'exam' ? '■' : '▶︎'} Test
                </button>
              </div>
            )}

            {phase === 'exam' && (
              <>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-stone-100 dark:hover:bg-stone-800">
                  <span className="relative inline-flex">
                    <input type="checkbox" className="peer sr-only" checked={handsFree} onChange={toggleHandsFree} disabled={!rec.supported} />
                    <span className="h-5 w-9 rounded-full bg-stone-300 transition peer-checked:bg-accent dark:bg-stone-700" />
                    <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:transtone-x-4" />
                  </span>
                  Freisprechmodus
                </label>
                <button
                  type="button"
                  onClick={runDebrief}
                  disabled={waiting}
                  className="rounded-full bg-stone-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-stone-700 disabled:opacity-50 dark:bg-white dark:text-stone-900 dark:hover:bg-stone-200"
                >
                  Prüfung beenden &amp; Auswertung
                </button>
              </>
            )}

            {authSession && !recovery && (
              <div className="flex items-center gap-2 border-l border-stone-200 pl-3 dark:border-stone-700">
                <span className="hidden max-w-[160px] truncate text-xs text-stone-500 md:inline" title={authSession.user.email}>
                  {authSession.user.email}
                </span>
                <button
                  type="button"
                  onClick={signOut}
                  className="rounded-lg px-2 py-1.5 text-sm text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
                >
                  Abmelden
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {shownError && (
        <div className="mx-auto mt-3 flex w-full max-w-7xl items-start gap-3 px-4">
          <div className="flex-1 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200" role="alert">
            {shownError}
          </div>
          <button type="button" onClick={() => setError('')} className="py-2 text-sm text-stone-500" aria-label="Meldung schliessen">
            ✕
          </button>
        </div>
      )}

      {!supabaseConfigured ? (
        <main className="mx-auto max-w-lg flex-1 px-4 py-16 text-center text-sm text-stone-600 dark:text-stone-400">
          <strong>Supabase ist nicht konfiguriert.</strong> Bitte <code>VITE_SUPABASE_URL</code> und{' '}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in <code>client/.env.local</code> setzen (siehe README).
        </main>
      ) : authSession === undefined ? (
        <main className="flex flex-1 items-center justify-center text-sm text-stone-500">Lädt …</main>
      ) : !authSession || recovery ? (
        <main className="flex flex-1 flex-col items-center">
          <AuthScreen setPassword={recovery && Boolean(authSession)} onPasswordSet={() => setRecovery(false)} />
        </main>
      ) : phase === 'setup' ? (
        <main className="flex flex-1 flex-col items-center">
          <div className="mt-6 w-48 sm:w-56">
            <Avatar state={starting || tts.preparing ? 'thinking' : tts.speaking ? 'talking' : 'idle'} expression="neutral" />
          </div>
          <SetupScreen onStart={startExam} busy={starting} health={health} />
          {tts.supported && tts.voices.length > 0 && !tts.hasNaturalVoice && (
            <p className="mx-4 mb-10 max-w-xl rounded-2xl bg-white p-4 text-sm text-stone-600 ring-1 ring-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:ring-stone-800">
              <strong className="text-stone-900 dark:text-stone-100">Tipp für eine natürlichere Stimme:</strong> Unter macOS{' '}
              <em>Systemeinstellungen → Bedienungshilfen → Gesprochene Inhalte → Systemstimme → Stimmen verwalten</em> eine
              deutsche Stimme in «Premium»- oder «Erweitert»-Qualität laden (z.&nbsp;B. Anna oder Markus) und danach diese Seite
              neu laden. In Chrome klingt auch «Google Deutsch» gut.
            </p>
          )}
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-7xl flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_420px]">
          {/* Avatar & Bedienung */}
          <section className="flex flex-col items-center justify-between rounded-3xl bg-gradient-to-b from-white to-stone-50 p-6 shadow-sm dark:from-stone-900 dark:to-stone-900/60">
            <div className="flex w-full flex-1 items-center justify-center">
              <div className="w-full max-w-[340px]">
                <Avatar state={avatarState} expression={expression} />
              </div>
            </div>

            {!rec.supported && (
              <p className="mb-3 max-w-md text-center text-xs text-amber-700 dark:text-amber-300">
                Spracherkennung wird in diesem Browser nicht unterstützt (empfohlen: Chrome, Edge oder Safari). Sie können Ihre
                Antworten eintippen.
              </p>
            )}

            <div className="flex w-full max-w-xl flex-col items-center gap-4">
              <div className="flex items-center gap-4">
                {lastExaminer ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (tts.speaking || tts.preparing) return tts.cancel();
                      tts.unlock();
                      tts.speak(lastExaminer.text);
                    }}
                    disabled={waiting}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-stone-600 shadow-sm ring-1 ring-stone-200 transition hover:text-stone-900 hover:ring-stone-300 disabled:opacity-40 dark:bg-stone-800 dark:text-stone-300 dark:ring-stone-700 dark:hover:text-white"
                    title={tts.speaking ? 'Sprachausgabe stoppen' : 'Letzte Frage wiederholen'}
                    aria-label={tts.speaking ? 'Sprachausgabe stoppen' : 'Letzte Frage wiederholen'}
                  >
                    {tts.speaking ? <IconStop /> : <IconReplay />}
                  </button>
                ) : (
                  <div className="w-11" />
                )}
                <TalkButton
                  listening={rec.listening}
                  waiting={waiting}
                  disabled={!rec.supported || waiting}
                  onPressStart={pressStart}
                  onPressEnd={pressEnd}
                />
                <div className="w-11" />
              </div>
              <p className="text-center text-xs text-stone-500">
                {rec.listening
                  ? handsFree && !pressRef.current
                    ? 'Freisprechmodus: Ihre Antwort wird nach einer kurzen Pause automatisch gesendet.'
                    : 'Loslassen zum Senden.'
                  : 'Taste gedrückt halten oder Leertaste halten, um zu antworten.'}
                {rec.listening && <span className="ml-1 text-stone-400">({rec.lang})</span>}
              </p>

              <form
                onSubmit={submitTyped}
                className="flex w-full items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-sm ring-1 ring-stone-200 focus-within:ring-2 focus-within:ring-accent/40 dark:bg-stone-800 dark:ring-stone-700"
              >
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="Oder Antwort eintippen …"
                  className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-stone-400 focus:outline-none"
                  aria-label="Antwort eintippen"
                />
                <button
                  type="submit"
                  disabled={!typed.trim() || waiting}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition hover:bg-accent-dark disabled:bg-stone-200 disabled:text-stone-400 dark:disabled:bg-stone-700"
                  aria-label="Antwort senden"
                  title="Senden"
                >
                  <IconSend />
                </button>
              </form>
            </div>
          </section>

          {/* Seitenleiste: Prüfungsprotokoll */}
          <aside className="flex max-h-[calc(100vh-6rem)] min-h-[420px] flex-col overflow-hidden rounded-3xl bg-stone-50 shadow-sm lg:sticky lg:top-20 dark:bg-stone-900">
            <ReferenceCard notes={latest?.legalNotes} citations={latest?.citations} allCitations={allCitations} />
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5 dark:border-stone-800">
              <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-400">Prüfungsprotokoll</h2>
              <span className="text-xs text-stone-500">{entries.length} Beiträge</span>
            </div>
            <div className="flex-1 overflow-y-auto">
              <Transcript entries={entries} interim={rec.interim} thinking={waiting} />
            </div>
          </aside>
        </main>
      )}

      {debrief.open && (
        <DebriefModal
          loading={debrief.loading}
          error={debrief.error}
          debrief={debrief.data}
          onClose={() => setDebrief((d) => ({ ...d, open: false }))}
          onRestart={resetToSetup}
          onRetry={runDebrief}
        />
      )}
    </div>
  );
}
