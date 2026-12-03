// Prüfung von Bundesrecht-Fundstellen am geltenden Text auf fedlex.admin.ch.
// Ablauf: Abkürzung → SR-Nummer → aktuelle Fassung (SPARQL) → HTML einlesen → Artikel im Cache (Tabelle fedlex_articles).

const SPARQL = 'https://fedlex.data.admin.ch/sparqlendpoint';
const REFRESH_DAYS = 7;

// Gängige Bundeserlasse für die Anwaltsprüfung (Abkürzung → SR-Nummer)
export const LAWS = {
  BV: '101', ZGB: '210', OR: '220', VVG: '221.229.1', PrHG: '221.112.944', FusG: '221.301', DSG: '235.1',
  UWG: '241', KG: '251', ZPO: '272', SchKG: '281.1', IPRG: '291', StGB: '311.0', StPO: '312.0',
  JStPO: '312.1', OHG: '312.5', VStrR: '313.0', VwVG: '172.021', BGG: '173.110', VGG: '173.32',
  BüG: '141.0', AIG: '142.20', AsylG: '142.31', GlG: '151.1', RPG: '700', USG: '814.01', SVG: '741.01',
  ArG: '822.11', ATSG: '830.1', BGFA: '935.61', DBG: '642.11', StHG: '642.14', EMRK: '0.101',
};

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));

const strip = (html) =>
  decode(
    html
      .replace(/<sup><a [^>]*href="#fn-[^"]*"[^>]*>.*?<\/a><\/sup>/g, '') // Fussnotenzeichen
      .replace(/<sup>(\d+[a-z]*)<\/sup>/g, ' $1 ') // Absatznummern
      .replace(/<\/(p|dd|li)>/g, '$&\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();

/** HTML einer Fassung in Artikel zerlegen: [{ art: '40a', text, abs: ['1','2'], repealed }] */
export function parseLawHtml(html) {
  const out = [];
  const parts = html.split(/<article id="/).slice(1);
  for (const part of parts) {
    const id = /^([^"]+)"/.exec(part)?.[1] ?? '';
    // Nur Artikel des Haupterlasses (keine Übergangs- und Schlussbestimmungen «disp_…/art_…»)
    const m = /^art_(\d+)(?:_([a-z]+))?$/.exec(id);
    if (!m) continue;
    const art = m[1] + (m[2] ?? '');
    let body = part.slice(id.length + 2).replace(/<\/article>[\s\S]*$/, '');
    body = body.replace(/<h6[\s\S]*?<\/h6>/, '').replace(/<div class="footnotes">[\s\S]*?<\/div>/g, '');
    const abs = [...body.matchAll(/<p class="absatz[^"]*"><sup>(\d+[a-z]*)<\/sup>/g)].map((x) => x[1]);
    const text = strip(body);
    const repealed = !text || /^(…|\.\.\.)$/.test(text) || /^Aufgehoben/i.test(text);
    if (!out.some((a) => a.art === art)) out.push({ art, text: text.slice(0, 8000), abs, repealed });
  }
  return out;
}

/** Fundstelle zerlegen: «Art. 41 Abs. 1 OR» → { law: 'OR', art: '41', abs: '1' }; sonst null. */
export function parseRef(ref) {
  const s = String(ref);
  if (/SchlT|Schlusstitel|ÜB|UeB|Übergangsbest/i.test(s)) return null;
  const m = /(?:Art\.?|Artikel)\s*(\d+)\s*(bis|ter|quater|quinquies|sexies|septies|octies|[a-z])?\b/i.exec(s);
  if (!m) return null;
  const words = s.slice(m.index).match(/[A-Za-zÄÖÜäöü]+/g) ?? [];
  const law = [...words].reverse().find((w) => LAWS[w]);
  if (!law) return null;
  const abs = /(?:Abs\.|Absatz)\s*(\d+[a-z]*)/i.exec(s.slice(m.index))?.[1] ?? null;
  return { law, art: m[1] + (m[2] ?? '').toLowerCase(), abs };
}

async function sparql(query) {
  const url = `${SPARQL}?query=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`fedlex SPARQL ${res.status}`);
  return (await res.json()).results.bindings;
}

/** Aktuell geltende deutsche HTML-Fassung eines Erlasses (nach SR-Nummer). */
export async function currentVersion(sr) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await sparql(`PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
SELECT ?date ?file WHERE {
  ?act jolux:classifiedByTaxonomyEntry/skos:notation ?sr .
  FILTER(str(?sr) = "${sr}" && CONTAINS(STR(?act), "/eli/cc/"))
  ?c jolux:isMemberOf ?act ; jolux:dateApplicability ?date ; jolux:isRealizedBy ?e .
  ?e jolux:language <http://publications.europa.eu/resource/authority/language/DEU> ; jolux:isEmbodiedBy ?m .
  ?m jolux:userFormat <https://fedlex.data.admin.ch/vocabulary/user-format/html> ; jolux:isExemplifiedBy ?file .
  FILTER(?date <= "${today}"^^<http://www.w3.org/2001/XMLSchema#date>)
} ORDER BY DESC(?date) LIMIT 1`);
  if (!rows.length) throw new Error(`Keine Fassung für SR ${sr} gefunden`);
  return { date: rows[0].date.value, file: rows[0].file.value };
}

/** Sorgt dafür, dass der Erlass aktuell im Cache liegt; liefert den Stand (Datum). */
async function ensureLaw(admin, law) {
  const { data: row } = await admin.from('fedlex_laws').select('version, checked_at').eq('law', law).maybeSingle();
  const fresh = row && Date.now() - new Date(row.checked_at).getTime() < REFRESH_DAYS * 86400e3;
  if (fresh) return row.version;

  const { date, file } = await currentVersion(LAWS[law]);
  if (row?.version !== date) {
    const res = await fetch(file, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`fedlex HTML ${res.status}`);
    const articles = parseLawHtml(await res.text());
    if (articles.length < 3) throw new Error(`fedlex: ${law} konnte nicht gelesen werden`);
    // Erlass zuerst eintragen (Fremdschlüssel), als «veraltet» markiert, bis alle Artikel gespeichert sind
    const { error: lawError } = await admin
      .from('fedlex_laws')
      .upsert({ law, sr: LAWS[law], version: date, checked_at: new Date(0).toISOString() });
    if (lawError) throw new Error(`fedlex-Cache: ${lawError.message}`);
    await admin.from('fedlex_articles').delete().eq('law', law);
    for (let i = 0; i < articles.length; i += 500) {
      const { error } = await admin
        .from('fedlex_articles')
        .upsert(articles.slice(i, i + 500).map((a) => ({ law, ...a })), { onConflict: 'law,art' });
      if (error) throw new Error(`fedlex-Cache: ${error.message}`);
    }
  }
  await admin.from('fedlex_laws').upsert({ law, sr: LAWS[law], version: date, checked_at: new Date().toISOString() });
  return date;
}

const stand = (d) => d.split('-').reverse().map((x, i) => (i < 2 ? String(Number(x)) : x)).join('.');

/**
 * Noch nicht belegte Fundstellen aus Bundesgesetzen an fedlex prüfen.
 * citations: Ausgabe von verifyCitations → gleiche Liste, ergänzt um Status und Hinweis.
 */
export async function verifyFederal(citations, admin) {
  const todo = citations.map((c) => (c.status === 'belegt' ? null : parseRef(c.ref)));
  if (!admin || !todo.some(Boolean)) return citations;

  const laws = [...new Set(todo.filter(Boolean).map((t) => t.law))];
  const versions = {};
  await Promise.all(
    laws.map(async (law) => {
      try {
        versions[law] = await ensureLaw(admin, law);
      } catch (e) {
        console.warn('[fedlex]', law, e?.message ?? e);
      }
    }),
  );

  const lookups = todo.filter((t) => t && versions[t.law]);
  const found = new Map();
  if (lookups.length) {
    const ors = lookups.map((t) => `and(law.eq.${t.law},art.eq.${t.art})`).join(',');
    const { data } = await admin.from('fedlex_articles').select('law, art, text, abs, repealed').or(ors);
    for (const a of data ?? []) found.set(`${a.law}|${a.art}`, a);
  }

  return citations.map((c, i) => {
    const t = todo[i];
    if (!t || !versions[t.law]) return c;
    const source = `fedlex · SR ${LAWS[t.law]} (Stand ${stand(versions[t.law])})`;
    const a = found.get(`${t.law}|${t.art}`);
    if (!a) return { ...c, status: 'unbelegt', source, quote: '', note: `Art. ${t.art} ${t.law} gibt es nicht.` };
    if (a.repealed) return { ...c, status: 'unbelegt', source, quote: '', note: `Art. ${t.art} ${t.law} ist aufgehoben.` };
    if (t.abs && a.abs.length && !a.abs.includes(t.abs)) {
      return { ...c, status: 'unbelegt', source, quote: a.text.slice(0, 600), note: `Art. ${t.art} ${t.law} hat keinen Abs. ${t.abs}.` };
    }
    // Wortlaut des genannten Absatzes (sonst Artikelanfang) anzeigen
    let quote = a.text;
    if (t.abs) {
      const m = new RegExp(`(?:^|\\n)${t.abs} ([\\s\\S]*?)(?=\\n\\d+[a-z]* |$)`).exec(a.text);
      if (m) quote = m[1];
    }
    return { ...c, status: 'belegt', source, quote: quote.slice(0, 600), note: '' };
  });
}
