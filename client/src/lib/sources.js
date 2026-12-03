import { supabase } from './supabase.js';

export const MAX_SOURCE_CHARS = 1_500_000; // pro Quelle
export const MAX_EXAM_CHARS = 1_500_000; // Summe pro Prüfung (Server prüft ebenfalls)
const MAX_FILE_MB = 50;

export const SOURCE_AREAS = [
  ['privatrecht', 'Privatrecht'],
  ['strafrecht', 'Strafrecht'],
  ['oeffentlich', 'Öffentliches Recht'],
  ['zpo', 'ZPO & SchKG'],
];

/** Grobe Schätzung: deutscher Gesetzestext ≈ 3.5 Zeichen pro Token. */
export const estimateTokens = (chars) => Math.round(chars / 3.5);

/** Passt die Quelle zum Rechtsgebiet? Ohne Zuordnung = immer; «gemischt» = alle. */
export const matchesArea = (source, area) => !source.areas?.length || area === 'gemischt' || source.areas.includes(area);

function db() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert.');
  return supabase.from('sources');
}

export async function listSources() {
  const { data, error } = await db().select('id, name, areas, chars, created_at').order('created_at');
  if (error) throw new Error(`Quellen konnten nicht geladen werden: ${error.message}`);
  return data;
}

export async function addSource({ name, content, areas = [] }) {
  const { data, error } = await db()
    .insert({ name: name.slice(0, 200), content, chars: content.length, areas })
    .select('id, name, areas, chars, created_at')
    .single();
  if (error) throw new Error(`Quelle konnte nicht gespeichert werden: ${error.message}`);
  return data;
}

export async function updateSource(id, patch) {
  const { error } = await db().update(patch).eq('id', id);
  if (error) throw new Error(`Quelle konnte nicht geändert werden: ${error.message}`);
}

export async function deleteSource(id) {
  const { error } = await db().delete().eq('id', id);
  if (error) throw new Error(`Quelle konnte nicht gelöscht werden: ${error.message}`);
}

/** Text aus .pdf, .txt oder .md lesen (im Browser, die Datei selbst wird nicht hochgeladen). */
export async function extractText(file, onProgress) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isText = /\.(txt|md|markdown)$/i.test(file.name) || file.type.startsWith('text/');
  if (!isPdf && !isText) throw new Error('Nur .pdf, .txt oder .md werden unterstützt.');
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Datei ist grösser als ${MAX_FILE_MB} MB.`);

  let text;
  if (isText) {
    text = await file.text();
  } else {
    const [pdfjs, { default: workerUrl }] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      const body = items.map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : '')).join('');
      pages.push(`[Seite ${i}]\n${body.replace(/[ \t]+\n/g, '\n').trim()}`);
      onProgress?.(i / pdf.numPages);
    }
    await pdf.cleanup?.();
    text = pages.join('\n\n');
    const letters = text.replace(/\[Seite \d+\]|\s/g, '').length;
    if (letters < pdf.numPages * 20) {
      throw new Error('In diesem PDF wurde kaum Text gefunden – vermutlich ein Scan. Bitte eine PDF-Version mit Text verwenden (z. B. von fedlex.admin.ch oder bgs.zg.ch).');
    }
  }
  text = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  if (!text) throw new Error('Die Datei ist leer.');
  if (text.length > MAX_SOURCE_CHARS) {
    throw new Error(
      `Die Quelle ist zu lang (${text.length.toLocaleString('de-CH')} Zeichen, max. ${MAX_SOURCE_CHARS.toLocaleString('de-CH')}). Bitte aufteilen.`,
    );
  }
  return text;
}
