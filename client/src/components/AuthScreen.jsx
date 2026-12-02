import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

const translate = (msg = '') => {
  if (/invalid login credentials/i.test(msg)) return 'E-Mail oder Passwort ist falsch.';
  if (/email not confirmed/i.test(msg)) return 'Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.';
  if (/password should be at least/i.test(msg)) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
  if (/rate limit/i.test(msg)) return 'Zu viele Versuche. Bitte einen Moment warten.';
  return msg || 'Unbekannter Fehler.';
};

const input =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none dark:border-stone-700 dark:bg-stone-800';

/**
 * Schlichte Anmeldung (E-Mail + Passwort). Konten werden per Einladung angelegt;
 * `setPassword` zeigt nach einem Einladungs- oder Reset-Link das Formular «Passwort festlegen».
 */
export default function AuthScreen({ setPassword = false, onPasswordSet }) {
  const [email, setEmail] = useState('');
  const [password, setPasswordValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error: err } = setPassword
        ? await supabase.auth.updateUser({ password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (err) throw err;
      if (setPassword) onPasswordSet?.();
    } catch (err) {
      setError(translate(err.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-16">
      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow-sm dark:bg-stone-900">
        <h2 className="mb-2 text-xl font-bold">{setPassword ? 'Passwort festlegen' : 'Anmelden'}</h2>
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {error}
          </div>
        )}
        {!setPassword && (
          <label className="block text-sm">
            <span className="mb-1 block font-medium">E-Mail</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1 block font-medium">{setPassword ? 'Neues Passwort (mind. 8 Zeichen)' : 'Passwort'}</span>
          <input
            type="password"
            required
            minLength={setPassword ? 8 : undefined}
            autoComplete={setPassword ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPasswordValue(e.target.value)}
            className={input}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-accent py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50"
        >
          {busy ? 'Bitte warten …' : setPassword ? 'Speichern' : 'Anmelden'}
        </button>
      </form>
    </div>
  );
}
