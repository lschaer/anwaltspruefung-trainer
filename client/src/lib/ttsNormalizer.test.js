// Ausführen mit: npm --prefix client run test:tts
import assert from 'node:assert/strict';
import { normalizeForSpeech as n } from './ttsNormalizer.js';

const cases = [
  ['Art. 41 Abs. 1 OR', 'Artikel 41 Absatz 1 O-R'],
  ['Art. 97 ff. OR', 'Artikel 97 folgende O-R'],
  ['Art. 8 i.V.m. Art. 2 ZGB', 'Artikel 8 in Verbindung mit Artikel 2 Z-G-B'],
  ['Art. 312 lit. a Ziff. 2 StPO', 'Artikel 312 Litera a Ziffer 2 S-T-P-O'],
  ['Klage bzw. Beschwerde', 'Klage beziehungsweise Beschwerde'],
  ['BGE 140 III 86 E. 2.3', 'B-G-E 140 drei 86 Erwägung 2 Punkt 3'],
  ['vgl. BGE 137 III 539', 'vergleiche B-G-E 137 drei 539'],
  ['Art. 74 SchKG', 'Artikel 74 Schuldbetreibungs- und Konkursgesetz'],
  ['Die ORDNUNG', 'Die ORDNUNG'], // OR nur als ganzes Wort
  ['Strasse', 'Strasse'],
  ['Grösse', 'Grösse'],
];

for (const [input, expected] of cases) assert.equal(n(input), expected, `Eingabe: ${input}`);
console.log(`✓ ${cases.length} Normalizer-Tests bestanden`);
