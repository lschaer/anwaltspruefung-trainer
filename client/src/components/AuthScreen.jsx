import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

const TITLES = {
  login: 'Anmelden',
  signup: 'Konto erstellen',
  reset: 'Passwort zurücksetzen',
  recovery: 'Neues Passwort festlegen',
};

const translate = (msg = '') => {
  if (/invalid login credentials/i.test(msg)) return 'E-Mail oder Passwort ist falsch.';
  if (/email not confirmed/i.test(msg)) return 'Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse (Link im Posteingang).';
  if (/already registered|already been registered/i.test(msg)) return 'Für diese E-Mail-Adresse besteht bereits ein Konto.';
  if (/password should be at least/i.test(msg)) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
  if (/signups not allowed|signup is disabled/i.test(msg)) return 'Neue Registrierungen sind derzeit deaktiviert.';
  if (/rate limit/i.test(msg)) return 'Zu viele Versuche. Bitte einen Moment warten.';
  return msg || 'Unbekannter Fehler.';
};

/** Login, Registrierung und Passwort-Reset (Supabase Auth, E-Mail + Passwort). */
export default function AuthScreen({ recovery = false, onRecovered }) {
  const [view, setView] = useState(recovery ? 'recovery' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const redirectTo = window.location.origin + window.location.pathname;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (view === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else if (view === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (err) throw err;
        if (!data.session) {
          setInfo('Fast geschafft: Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link, den wir Ihnen gesendet haben.');
          setView('login');
        }
      } else if (view === 'reset') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (err) throw err;
        setInfo('Falls ein Konto existiert, haben wir Ihnen einen Link zum Zurücksetzen gesendet.');
        setView('login');
      } else if (view === 'recovery') {
        const { error: err } = await supabase.auth.updateUser({ password });
        if (err) throw err;
        onRecovered?.();
      }
    } catch (err) {
      setError(translate(err.message));
    } finally {
      setBusy(false);
    }
  };

  const input =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-swiss focus:outline-none dark:border-slate-700 dark:bg-slate-800';

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-8">
      <div className="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
        <h2 className="text-xl font-bold">{TITLES[view]}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {view === 'signup'
            ? 'Mit einem Konto werden Ihre Prüfungen Ihnen zugeordnet.'
            : view === 'reset'
              ? 'Wir senden Ihnen einen Link per E-Mail.'
              : view === 'recovery'
                ? 'Wählen Sie ein neues Passwort (mind. 8 Zeichen).'
                : 'Melden Sie sich an, um eine Prüfung zu starten.'}
        </p>

        {info && (
          <div className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200">{info}</div>
        )}
        {error && (
          <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="mt-5 space-y-3">
          {view !== 'recovery' && (
            <label className="block text-sm">
              <span className="mb-1 block font-medium">E-Mail</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
            </label>
          )}
          {view !== 'reset' && (
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{view === 'recovery' ? 'Neues Passwort' : 'Passwort'}</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={input}
              />
            </label>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-swiss py-2.5 text-sm font-semibold text-white hover:bg-swiss-dark disabled:opacity-50"
          >
            {busy ? 'Bitte warten …' : TITLES[view]}
          </button>
        </form>

        {view !== 'recovery' && (
          <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
            {view === 'login' ? (
              <>
                <button type="button" className="text-swiss hover:underline" onClick={() => setView('signup')}>
                  Konto erstellen
                </button>
                <button type="button" className="text-slate-500 hover:underline" onClick={() => setView('reset')}>
                  Passwort vergessen?
                </button>
              </>
            ) : (
              <button type="button" className="text-swiss hover:underline" onClick={() => setView('login')}>
                ← Zurück zur Anmeldung
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
