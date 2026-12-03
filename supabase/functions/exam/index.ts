// Supabase Edge Function «exam»: Prüfungs-Backend (ersetzt den Express-Server).
// Aufruf: POST /functions/v1/exam  { action: 'health' | 'start' | 'answer' | 'debrief' | 'end', ... }
// Jede Anfrage braucht ein gültiges Supabase-Login (Authorization: Bearer <access_token>).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Anthropic from '@anthropic-ai/sdk';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  buildSystemPrompt,
  KICKOFF_TEXT,
  answerText,
  DEBRIEF_TEXT,
  TURN_SCHEMA,
  DEBRIEF_SCHEMA,
  MODUS_LABEL,
} from './prompts.js';
import { prepareSources, verifyCitations } from './verify.js';
import { verifyFederal } from './fedlex.js';

const MODEL = Deno.env.get('ANTHROPIC_MODEL') || 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_TEXT_NOTES = 400_000; // Zeichen
const MAX_SOURCE_CHARS = 1_500_000; // Summe aller Quellen pro Prüfung (≈ 400k Tokens)
const MAX_TTS_CHARS = 3000;
// Erlaubte Azure-Stimmen: männlich, Hochdeutsch; die erste ist Standard. Ist eine Stimme in der
// Region nicht verfügbar, wird auf AZURE_FALLBACK_VOICE ausgewichen.
const AZURE_VOICES = [
  'de-DE-Florian:DragonHDLatestNeural',
  'de-DE-FlorianMultilingualNeural',
  'de-DE-ConradNeural',
  'de-DE-KillianNeural',
];
// Ausweichreihenfolge, falls eine Stimme (z. B. HD im Gratis-Tarif) abgelehnt wird
const AZURE_FALLBACKS = ['de-DE-FlorianMultilingualNeural', 'de-DE-ConradNeural'];
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ||
  'https://study.luciusschaerer.space,http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((s) => s.trim());

class ExamError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const swissify = (s: unknown) => (typeof s === 'string' ? s.replace(/ß/g, 'ss') : s);

function deepSwissify(value: unknown): unknown {
  if (typeof value === 'string') return swissify(value);
  if (Array.isArray(value)) return value.map(deepSwissify);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepSwissify(v)]));
  }
  return value;
}

// Service-Client nur für den fedlex-Zwischenspeicher (Tabellen ohne Nutzerdaten)
let admin: SupabaseClient | null = null;
function getAdmin() {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) return null;
  admin ??= createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

/** Fundstellen prüfen: zuerst eigene Quellen, dann Bundesrecht an fedlex (Fehler dort sind nicht fatal). */
// deno-lint-ignore no-explicit-any
async function checkCitations(raw: any, prepared: any[]) {
  const local = verifyCitations(raw, prepared);
  try {
    return await verifyFederal(local, getAdmin());
  } catch (err) {
    console.warn('[fedlex] Prüfung fehlgeschlagen:', err);
    return local;
  }
}

// deno-lint-ignore no-explicit-any
async function cleanTurn(data: any, prepared: any[]) {
  return {
    spokenText: swissify(data.spokenText ?? ''),
    legalNotes: swissify(data.legalNotes ?? ''),
    // deno-lint-ignore no-explicit-any
    citations: (await checkCitations(data.citations, prepared)).map((c: any) => ({ ...c, ref: swissify(c.ref) })),
    expression: ['neutral', 'encouraging', 'probing'].includes(data.expression) ? data.expression : 'neutral',
  };
}

let anthropic: Anthropic | null = null;
function getAnthropic() {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    throw new ExamError('API-Schlüssel fehlt. Bitte ANTHROPIC_API_KEY als Supabase-Secret setzen.', 503);
  }
  anthropic ??= new Anthropic({ apiKey });
  return anthropic;
}

/**
 * Claude-Aufruf mit strukturierter JSON-Ausgabe. Nutzt serverseitige Refusal-Fallbacks (Beta);
 * falls diese nicht akzeptiert werden, wird ohne Fallbacks erneut versucht.
 */
// deno-lint-ignore no-explicit-any
async function callClaude({ system, messages, schema, effort, maxTokens = 16000 }: any) {
  const client = getAnthropic();
  const params = {
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages,
    thinking: { type: 'adaptive' },
    output_config: { effort, format: { type: 'json_schema', schema } },
    cache_control: { type: 'ephemeral' },
  };

  // deno-lint-ignore no-explicit-any
  let response: any;
  try {
    // deno-lint-ignore no-explicit-any
    response = await client.beta.messages.create({ ...params, betas: [FALLBACK_BETA], fallbacks: 'default' } as any);
  } catch (err) {
    if (err instanceof Anthropic.BadRequestError && /fallback/i.test(err.message)) {
      console.warn('[claude] Fallbacks nicht verfügbar – erneuter Versuch ohne Fallbacks.');
      // deno-lint-ignore no-explicit-any
      response = await client.messages.create(params as any);
    } else {
      throw err;
    }
  }

  if (response.stop_reason === 'refusal') {
    throw new ExamError('Die Anfrage wurde vom Modell abgelehnt. Bitte formulieren Sie Ihre Antwort anders.', 422);
  }
  if (response.stop_reason === 'max_tokens') {
    throw new ExamError('Die Antwort wurde abgeschnitten (Token-Limit). Bitte versuchen Sie es erneut.', 502);
  }

  const text = response.content
    // deno-lint-ignore no-explicit-any
    .filter((b: any) => b.type === 'text')
    // deno-lint-ignore no-explicit-any
    .map((b: any) => b.text)
    .join('');
  try {
    return { content: response.content, data: JSON.parse(text) };
  } catch {
    throw new ExamError('Die Antwort des Modells konnte nicht gelesen werden. Bitte erneut versuchen.', 502);
  }
}

// deno-lint-ignore no-explicit-any
function buildNotesBlock(notes: any) {
  if (!notes || !notes.data) return null;
  const title = String(notes.name || 'Lernunterlagen').slice(0, 200);
  if (notes.type === 'pdf') {
    return { type: 'document', title, source: { type: 'base64', media_type: 'application/pdf', data: notes.data } };
  }
  const text = String(notes.data);
  if (text.length > MAX_TEXT_NOTES) {
    throw new ExamError(
      `Die Notizen sind zu lang (${text.length.toLocaleString('de-CH')} Zeichen, max. ${MAX_TEXT_NOTES.toLocaleString('de-CH')}). Bitte kürzen oder aufteilen.`,
      413,
    );
  }
  if (!text.trim()) throw new ExamError('Die hochgeladene Datei ist leer.', 400);
  return { type: 'document', title, source: { type: 'text', media_type: 'text/plain', data: text } };
}

const escapeXml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** Text per Azure Speech (neuronale Stimme) in MP3 umwandeln. */
async function synthesize(text: string, voice: string, rate: number, tried: string[] = []): Promise<ArrayBuffer> {
  const key = Deno.env.get('AZURE_SPEECH_KEY');
  const region = Deno.env.get('AZURE_SPEECH_REGION');
  if (!key || !region) throw new ExamError('Cloud-Stimme ist nicht eingerichtet (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION fehlen).', 503);
  const v = AZURE_VOICES.includes(voice) ? voice : AZURE_VOICES[0];
  const pct = Math.round((Math.min(1.5, Math.max(0.5, rate || 1)) - 1) * 100);
  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="de-DE">` +
    // <lang> verhindert, dass mehrsprachige Stimmen bei Fachbegriffen die Sprache wechseln
    `<voice name="${v}"><lang xml:lang="de-DE"><prosody rate="${pct >= 0 ? '+' : ''}${pct}%">${escapeXml(text)}</prosody></lang></voice></speak>`;
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3',
      'User-Agent': 'anwaltspruefung-trainer',
    },
    body: ssml,
  });
  if (res.status === 401 || res.status === 403) throw new ExamError('Azure-Schlüssel oder -Region ist ungültig.', 502);
  if (!res.ok && res.status !== 429 && res.status !== 401) {
    const next = AZURE_FALLBACKS.find((f) => f !== v && !tried.includes(f));
    if (next) {
      console.warn(`Azure-Stimme ${v} abgelehnt (HTTP ${res.status}) – weiche auf ${next} aus.`);
      return synthesize(text, next, rate, [...tried, v]);
    }
  }
  if (res.status === 429) throw new ExamError('Azure-Sprachkontingent erschöpft oder Rate-Limit erreicht.', 429);
  if (!res.ok) throw new ExamError(`Fehler der Azure-Sprachausgabe (${res.status}).`, 502);
  return await res.arrayBuffer();
}

/** Eigene Quellen laden (RLS: nur die der angemeldeten Person), in der gewünschten Reihenfolge. */
async function loadSources(db: SupabaseClient, ids: unknown) {
  const list = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string').slice(0, 50) : [];
  if (!list.length) return [];
  const { data, error } = await db.from('sources').select('id, name, content').in('id', list);
  if (error) throw new ExamError(`Quellen konnten nicht geladen werden: ${error.message}`, 500);
  const byId = new Map((data ?? []).map((s) => [s.id, s]));
  // deno-lint-ignore no-explicit-any
  return list.map((id) => byId.get(id)).filter(Boolean) as any[];
}

/** Quellen als Dokumente vor den ersten Benutzerbeitrag setzen (nicht gespeichert, immer gleich → Cache-Treffer). */
// deno-lint-ignore no-explicit-any
function withSources(messages: any[], sources: any[]) {
  if (!sources.length || !messages.length) return messages;
  const docs = sources.map((s) => ({
    type: 'document',
    title: String(s.name).slice(0, 200),
    source: { type: 'text', media_type: 'text/plain', data: s.content },
  }));
  const [first, ...rest] = messages;
  const content = typeof first.content === 'string' ? [{ type: 'text', text: first.content }] : first.content;
  return [{ ...first, content: [...docs, ...content] }, ...rest];
}

async function loadSession(db: SupabaseClient, id: unknown) {
  if (typeof id !== 'string') throw new ExamError('Sitzungs-ID fehlt.', 400);
  const { data, error } = await db
    .from('exam_sessions')
    .select('id, system, messages, source_ids')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ExamError(`Datenbankfehler: ${error.message}`, 500);
  if (!data) throw new ExamError('Diese Prüfungssitzung existiert nicht mehr. Bitte starten Sie eine neue Prüfung.', 404);
  return data;
}

// deno-lint-ignore no-explicit-any
async function handle(action: string, body: any, db: SupabaseClient, userId: string) {
  switch (action) {
    case 'health':
      return {
        ok: true,
        model: MODEL,
        hasKey: Boolean(Deno.env.get('ANTHROPIC_API_KEY')),
        cloudVoices: Deno.env.get('AZURE_SPEECH_KEY') && Deno.env.get('AZURE_SPEECH_REGION') ? AZURE_VOICES : [],
      };

    case 'start': {
      const { mode = 'kurzfall', area = 'gemischt', notes, sourceIds } = body;
      // deno-lint-ignore no-explicit-any
      if (!(MODUS_LABEL as any)[mode]) throw new ExamError('Unbekannter Prüfungsmodus.', 400);
      const notesBlock = buildNotesBlock(notes);
      if (mode === 'notizen' && !notesBlock) {
        throw new ExamError('Bitte laden Sie zuerst Ihre Notizen (.txt, .md oder .pdf) hoch.', 400);
      }
      const sources = await loadSources(db, sourceIds);
      const total = sources.reduce((n, s) => n + s.content.length, 0);
      if (total > MAX_SOURCE_CHARS) {
        throw new ExamError(
          `Die gewählten Quellen sind zu umfangreich (${total.toLocaleString('de-CH')} Zeichen, max. ${MAX_SOURCE_CHARS.toLocaleString('de-CH')}). Bitte weniger Quellen auswählen.`,
          413,
        );
      }
      const system = buildSystemPrompt(mode, area, sources.length > 0);
      // deno-lint-ignore no-explicit-any
      const firstContent: any[] = [];
      if (notesBlock) firstContent.push(notesBlock);
      firstContent.push({ type: 'text', text: KICKOFF_TEXT });
      // deno-lint-ignore no-explicit-any
      const messages: any[] = [{ role: 'user', content: firstContent }];

      const { content, data } = await callClaude({
        system,
        messages: withSources(messages, sources),
        schema: TURN_SCHEMA,
        effort: 'low',
      });
      messages.push({ role: 'assistant', content });

      const { data: row, error } = await db
        .from('exam_sessions')
        .insert({ user_id: userId, mode, area, system, messages, source_ids: sources.map((s) => s.id) })
        .select('id')
        .single();
      if (error) throw new ExamError(`Sitzung konnte nicht gespeichert werden: ${error.message}`, 500);
      return { sessionId: row.id, reply: await cleanTurn(data, prepareSources(sources)) };
    }

    case 'answer': {
      const session = await loadSession(db, body.sessionId);
      const text = String(body.text ?? '').trim();
      if (!text) throw new ExamError('Leere Antwort.', 400);
      if (text.length > 8000) throw new ExamError('Antwort zu lang.', 413);

      const sources = await loadSources(db, session.source_ids);
      const pending = [...session.messages, { role: 'user', content: answerText(text) }];
      const { content, data } = await callClaude({
        system: session.system,
        messages: withSources(pending, sources),
        schema: TURN_SCHEMA,
        effort: 'low',
      });
      // Erst nach erfolgreicher Antwort speichern (Verlauf bleibt append-only)
      pending.push({ role: 'assistant', content });
      const { error } = await db
        .from('exam_sessions')
        .update({ messages: pending, updated_at: new Date().toISOString() })
        .eq('id', session.id);
      if (error) throw new ExamError(`Sitzung konnte nicht gespeichert werden: ${error.message}`, 500);
      return { reply: await cleanTurn(data, prepareSources(sources)) };
    }

    case 'debrief': {
      const session = await loadSession(db, body.sessionId);
      const sources = await loadSources(db, session.source_ids);
      const { data } = await callClaude({
        system: session.system,
        messages: withSources([...session.messages, { role: 'user', content: DEBRIEF_TEXT }], sources),
        schema: DEBRIEF_SCHEMA,
        effort: 'medium',
      });
      return { debrief: deepSwissify(data) };
    }

    case 'end': {
      if (typeof body.sessionId === 'string') await db.from('exam_sessions').delete().eq('id', body.sessionId);
      return { ok: true };
    }

    default:
      throw new ExamError('Unbekannte Aktion.', 400);
  }
}

function errorResponse(err: unknown): { status: number; message: string } {
  if (err instanceof ExamError) return { status: err.status, message: err.message };
  if (err instanceof Anthropic.AuthenticationError) {
    return { status: 502, message: 'Der Anthropic-API-Schlüssel ist ungültig. Bitte das Supabase-Secret prüfen.' };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { status: 429, message: 'Zu viele Anfragen (Rate-Limit). Bitte einen Moment warten.' };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { status: 400, message: `Ungültige Anfrage an die Claude API: ${err.message}` };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { status: 503, message: 'Keine Verbindung zur Claude API. Bitte erneut versuchen.' };
  }
  if (err instanceof Anthropic.APIError) {
    return { status: 502, message: `Fehler der Claude API (${err.status ?? '?'}). Bitte erneut versuchen.` };
  }
  return { status: 500, message: 'Unerwarteter Serverfehler.' };
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  try {
    if (req.method !== 'POST') throw new ExamError('Nur POST erlaubt.', 405);

    // Login prüfen; DB-Zugriffe laufen mit dem Token der Nutzerin bzw. des Nutzers (RLS greift)
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) throw new ExamError('Bitte melden Sie sich an.', 401);
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    if (userError || !userData?.user) throw new ExamError('Sitzung abgelaufen. Bitte melden Sie sich erneut an.', 401);

    const body = await req.json().catch(() => ({}));
    if (body.action === 'tts') {
      const text = String(body.text ?? '').trim().slice(0, MAX_TTS_CHARS);
      if (!text) throw new ExamError('Kein Text für die Sprachausgabe.', 400);
      const audio = await synthesize(text, String(body.voice ?? ''), Number(body.rate) || 1);
      // application/octet-stream → supabase-js liefert einen Blob
      return new Response(audio, { headers: { ...cors, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
    }
    return json(await handle(String(body.action ?? ''), body, db, userData.user.id));
  } catch (err) {
    const { status, message } = errorResponse(err);
    if (!(err instanceof ExamError)) console.error('[exam]', err);
    return json({ error: message }, status);
  }
});
