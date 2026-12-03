// Abgleich der von Claude genannten Fundstellen mit den eigenen Quellen der Nutzerin bzw. des Nutzers.
// Belegt ist eine Fundstelle, wenn ihr wörtliches Zitat in einem Dokument steht und – bei Artikeln,
// Paragraphen und BGE – die Nummer im Zitat oder kurz davor im Dokument vorkommt.

const WINDOW_BEFORE = 4000; // Zeichen (normalisiert) vor dem Zitat, in denen die Artikelüberschrift stehen darf
const MIN_QUOTE = 20; // normalisierte Zeichen

/** Nur Kleinbuchstaben, Ziffern, § (und _ zwischen Zahlen) behalten – unempfindlich gegen Zeilenumbrüche, Trennstriche, Anführungszeichen. */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    // Zahlen nicht verschmelzen («Art. 41 ¹Wer» ≠ «Art. 411»)
    .replace(/(\p{N})[^\p{L}\p{N}§]+(?=\p{N})/gu, '$1_')
    .replace(/[^\p{L}\p{N}§_]+/gu, '');
}

/** Prüfmuster aus der Fundstelle: Art./§-Nummer oder BGE-Fundstelle (normalisiert). */
function identifier(ref) {
  const bge = /BGE\s*(\d{2,3})\s*(Ia|Ib|IV|VI|V|III|II|I)\s*(\d+)/i.exec(ref);
  if (bge) return { kind: 'bge', key: normalize(`bge${bge[1]}${bge[2]}${bge[3]}`) };
  const art = /(?:Art\.?|Artikel|§|Paragraph|Par\.)\s*(\d+[a-z]{0,6})/i.exec(ref);
  if (art) return { kind: 'art', num: art[1].toLowerCase() };
  return null;
}

/** Bereitet die Quellen einmal pro Anfrage vor. */
export function prepareSources(sources) {
  return sources.map((s) => ({ name: s.name, norm: normalize(`${s.name}\n${s.content}`) }));
}

/**
 * citations: [{ fundstelle, quelle, zitat }] → [{ ref, status, source, quote }]
 * status: 'belegt' | 'unbelegt' | 'ungeprueft' (keine Quellen in dieser Prüfung)
 */
export function verifyCitations(citations, prepared) {
  return (Array.isArray(citations) ? citations : [])
    .map((c) => (typeof c === 'string' ? { fundstelle: c, quelle: '', zitat: '' } : c ?? {}))
    .filter((c) => String(c.fundstelle ?? '').trim())
    .map((c) => {
      const ref = String(c.fundstelle).trim();
      const quote = String(c.zitat ?? '').trim();
      const out = { ref, status: 'ungeprueft', source: '', quote: '' };
      if (!prepared.length) return out;
      out.status = 'unbelegt';
      const q = normalize(quote);
      if (q.length < MIN_QUOTE) return out;
      const id = identifier(ref);
      // Genanntes Dokument zuerst, dann alle übrigen
      const order = [...prepared].sort((a, b) => (b.name === c.quelle) - (a.name === c.quelle));
      for (const doc of order) {
        let pos = doc.norm.indexOf(q);
        while (pos !== -1) {
          if (matchesId(doc.norm, pos, q.length, id)) {
            return { ref, status: 'belegt', source: doc.name, quote };
          }
          pos = doc.norm.indexOf(q, pos + 1);
        }
      }
      return out;
    });
}

function matchesId(norm, pos, len, id) {
  if (!id) return true;
  if (id.kind === 'bge') return norm.includes(id.key);
  const same = new RegExp(`^${id.num}(?![0-9])`);
  // Nummer steht im Zitat selbst …
  for (const m of norm.slice(pos, pos + len).matchAll(/(?:art|§)(\d+[a-z]{0,6})/g)) if (same.test(m[1])) return true;
  // … oder unter den letzten drei Artikel-/Paragraphennennungen davor (Überschrift + Querverweise)
  const before = [...norm.slice(Math.max(0, pos - WINDOW_BEFORE), pos).matchAll(/(?:art|§)(\d+[a-z]{0,6})/g)];
  return before.slice(-3).some((m) => same.test(m[1]));
}
