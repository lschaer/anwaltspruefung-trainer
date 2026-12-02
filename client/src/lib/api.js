import { supabase } from './supabase.js';

const MAX_FILE_MB = 10;

/** Ruft die Edge Function «exam» mit dem Login der aktuellen Nutzerin bzw. des Nutzers auf. */
async function call(action, payload = {}) {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert (VITE_SUPABASE_URL fehlt).');
  const { data, error } = await supabase.functions.invoke('exam', { body: { action, ...payload } });
  if (!error) return data;

  // Fehlermeldung des Servers auslesen (FunctionsHttpError → error.context ist die Response)
  let message = '';
  try {
    const body = await error.context?.json?.();
    message = body?.error ?? '';
  } catch {
    /* keine JSON-Antwort */
  }
  if (!message) {
    message =
      error.name === 'FunctionsFetchError'
        ? 'Server nicht erreichbar. Bitte Internetverbindung prüfen.'
        : error.message || 'Unbekannter Fehler.';
  }
  throw new Error(message);
}

export const api = {
  health: () => call('health'),
  start: (body) => call('start', body),
  answer: (sessionId, text) => call('answer', { sessionId, text }),
  debrief: (sessionId) => call('debrief', { sessionId }),
  end: (sessionId) => call('end', { sessionId }).catch(() => {}),
  /** Neuronale Cloud-Stimme (Azure) – liefert MP3 als Blob. */
  tts: (text, voice, rate) => call('tts', { text, voice, rate }),
};

/** Datei lesen: .txt/.md als Text, .pdf als Base64. */
export function readNotesFile(file) {
  return new Promise((resolve, reject) => {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText = /\.(txt|md|markdown)$/i.test(file.name) || file.type.startsWith('text/');
    if (!isPdf && !isText) return reject(new Error('Nur .txt, .md oder .pdf werden unterstützt.'));
    if (file.size > MAX_FILE_MB * 1024 * 1024) return reject(new Error(`Datei ist grösser als ${MAX_FILE_MB} MB.`));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    if (isPdf) {
      reader.onload = () =>
        resolve({ name: file.name, type: 'pdf', data: String(reader.result).split(',')[1], size: file.size });
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => resolve({ name: file.name, type: 'text', data: String(reader.result), size: file.size });
      reader.readAsText(file, 'utf-8');
    }
  });
}
