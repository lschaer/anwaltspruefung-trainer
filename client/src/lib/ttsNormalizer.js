// Wandelt Schweizer juristische Abkürzungen für die Sprachausgabe in ausgesprochene Formen um.
// Das schriftliche Protokoll behält die Abkürzungen – diese Funktion wird NUR vor SpeechSynthesis angewendet.

const ROMAN = { Ia: 'eins a', Ib: 'eins b', I: 'eins', II: 'zwei', III: 'drei', IV: 'vier', V: 'fünf', VI: 'sechs' };

// Reihenfolge ist wichtig: längere/zusammengesetzte Abkürzungen zuerst.
// Lookbehind/Lookahead statt \b, damit Abkürzungen mit Punkt sauber erkannt werden.
const B = '(?<![\\p{L}\\d])'; // Wortanfang
const E = '(?![\\p{L}\\d])'; // Wortende (für Abkürzungen ohne Punkt)

const RULES = [
  // Mehrteilige Abkürzungen
  [`${B}i\\.\\s?V\\.\\s?m\\.`, 'in Verbindung mit'],
  [`${B}i\\.\\s?S\\.\\s?v\\.`, 'im Sinne von'],
  [`${B}i\\.\\s?S\\.\\s?d\\.`, 'im Sinne des'],
  [`${B}i\\.\\s?d\\.\\s?R\\.`, 'in der Regel'],
  [`${B}i\\.\\s?c\\.`, 'in casu'],
  [`${B}z\\.\\s?B\\.`, 'zum Beispiel'],
  [`${B}d\\.\\s?h\\.`, 'das heisst'],
  [`${B}u\\.\\s?a\\.`, 'unter anderem'],
  [`${B}u\\.\\s?U\\.`, 'unter Umständen'],
  [`${B}o\\.\\s?Ä\\.`, 'oder Ähnliches'],
  [`${B}m\\.\\s?a\\.\\s?W\\.`, 'mit anderen Worten'],
  [`${B}m\\.\\s?E\\.`, 'meines Erachtens'],
  [`${B}a\\.\\s?M\\.`, 'anderer Meinung'],

  // Normzitate
  [`${B}Art\\.`, 'Artikel'],
  [`${B}Abs\\.`, 'Absatz'],
  [`${B}lit\\.`, 'Litera'],
  [`${B}Ziff\\.`, 'Ziffer'],
  [`${B}Bst\\.`, 'Buchstabe'],
  [`${B}Rz\\.`, 'Randziffer'],
  [`${B}Nr\\.`, 'Nummer'],
  [`${B}Erw\\.`, 'Erwägung'],
  [`(?<=\\d)\\s?ff\\.`, ' folgende'],
  [`(?<=\\d)\\s?f\\.`, ' folgender'],
  ['§', 'Paragraf '],

  // Allgemeine Abkürzungen
  [`${B}bzw\\.`, 'beziehungsweise'],
  [`${B}resp\\.`, 'respektive'],
  [`${B}vgl\\.`, 'vergleiche'],
  [`${B}sog\\.`, 'sogenannte'],
  [`${B}evtl\\.`, 'eventuell'],
  [`${B}ggf\\.`, 'gegebenenfalls'],
  [`${B}inkl\\.`, 'inklusive'],
  [`${B}gem\\.`, 'gemäss'],
  [`${B}insb\\.`, 'insbesondere'],
  [`${B}Mio\\.`, 'Millionen'],
  [`${B}Mrd\\.`, 'Milliarden'],
  [`${B}CHF${E}`, 'Franken'],
  [`${B}Fr\\.`, 'Franken'],

  // Gesetze und Gerichte (buchstabiert, wie in der Schweiz üblich gesprochen)
  [`${B}BGE${E}`, 'B-G-E'],
  [`${B}BGer${E}`, 'Bundesgericht'],
  [`${B}SchKG${E}`, 'Schuldbetreibungs- und Konkursgesetz'],
  [`${B}StGB${E}`, 'S-T-G-B'],
  [`${B}StPO${E}`, 'S-T-P-O'],
  [`${B}ZGB${E}`, 'Z-G-B'],
  [`${B}ZPO${E}`, 'Z-P-O'],
  [`${B}VwVG${E}`, 'V-W-V-G'],
  [`${B}BGG${E}`, 'B-G-G'],
  [`${B}VGG${E}`, 'V-G-G'],
  [`${B}IPRG${E}`, 'I-P-R-G'],
  [`${B}EMRK${E}`, 'E-M-R-K'],
  [`${B}SVG${E}`, 'S-V-G'],
  [`${B}BV${E}`, 'B-V'],
  [`${B}OR${E}`, 'O-R'],
];

const COMPILED = RULES.map(([src, repl]) => [new RegExp(src, 'gu'), repl]);

// "BGE 140 III 86 E. 2.3" -> "BGE 140 drei 86 Erwägung 2.3"
const BGE_REF = /(BGE\s+\d{2,3})\s+(Ia|Ib|IV|VI|V|III|II|I)\s+(\d+)(?:\s+E\.\s?([\d.]*\d))?/g;

export function normalizeForSpeech(text) {
  if (!text) return '';
  let out = String(text);

  out = out.replace(BGE_REF, (_m, head, roman, page, erw) => {
    let s = `${head} ${ROMAN[roman] ?? roman} ${page}`;
    if (erw) s += ` Erwägung ${erw.replace(/\./g, ' Punkt ')}`;
    return s;
  });

  for (const [re, repl] of COMPILED) out = out.replace(re, repl);

  return out
    .replace(/ß/g, 'ss')
    .replace(/[*_#`>]/g, '') // Markdown-Reste
    .replace(/\s{2,}/g, ' ')
    .trim();
}
