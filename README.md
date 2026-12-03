# Anwaltsprüfung · Mündlicher Prüfungstrainer

Interaktiver, deutschsprachiger Lernpartner für die mündliche Anwaltsprüfung in der Schweiz:
ein animierter Prüfungsexperte (SVG-Avatar) fragt Sie per Stimme ab, Claude spielt die Rolle der
Prüfungsexpertin bzw. des Prüfungsexperten.

- **Frontend:** Vite + React + Tailwind CSS (`client/`), gehostet auf GitHub Pages unter
  **https://study.luciusschaerer.space**
- **Backend:** Supabase Edge Function `exam` (`supabase/functions/exam/`) mit `@anthropic-ai/sdk`;
  Login per Supabase Auth (E-Mail + Passwort), Prüfungsverlauf in der Tabelle `exam_sessions` (RLS:
  jede Person sieht nur ihre eigenen Sitzungen).

## Einrichtung (einmalig)

1. **Supabase-Projekt** anlegen (https://supabase.com/dashboard), dann im Terminal:
   ```bash
   supabase login
   supabase link --project-ref <projekt-ref>
   supabase db push                      # Tabelle exam_sessions + RLS
   supabase config push                  # Auth: Site-URL & Redirects (study.luciusschaerer.space, localhost)
   npm run functions:deploy              # Edge Function «exam»
   cp supabase/.env.example supabase/.env   # ANTHROPIC_API_KEY eintragen
   npm run secrets:set
   ```
2. **GitHub-Repository-Variablen** setzen (Settings → Secrets and variables → Actions → Variables):
   `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API).
   Danach baut jeder Push auf `main` die Seite neu (`.github/workflows/deploy.yml`).
3. **DNS** (Hostpoint): `study` → CNAME `lschaer.github.io` (oder A-Records auf die GitHub-Pages-IPs).

## Lokal entwickeln

```bash
cp client/.env.example client/.env.local   # Supabase-URL + Publishable Key eintragen
npm run install:all
npm run dev                                # http://localhost:5173 (nutzt die deployte Edge Function)
```

Empfohlene Browser: **Chrome, Edge oder Safari** (Firefox hat keine Spracherkennung – dort Antworten
eintippen). Beim ersten «Sprechen» fragt der Browser nach dem Mikrofonzugriff.

## Konfiguration

| Ort | Variable | Bedeutung |
|---|---|---|
| Supabase-Secret | `ANTHROPIC_API_KEY` | Ihr API-Schlüssel (https://platform.claude.com/settings/keys) |
| Supabase-Secret | `ANTHROPIC_MODEL` | optional, Standard `claude-opus-5-5` |
| Supabase-Secret | `ALLOWED_ORIGINS` | optional, erlaubte Web-Origins (CORS) |
| Supabase-Secret | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | optional: neuronale Schweizer Stimmen «Jan» und «Leni» (Azure Speech). Ohne diese Werte werden die Browser-Stimmen genutzt. |
| GitHub-Variable / `client/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | öffentliche Supabase-Zugangsdaten |

**Zugang nur per Einladung:** Öffentliche Registrierung ist deaktiviert (`enable_signup: false`).
Neue Personen in Supabase unter *Authentication → Users → Invite user* einladen; der Link in der
E-Mail führt auf die Seite «Passwort festlegen». Die Anmeldeseite zeigt nur E-Mail und Passwort.

## Bedienung

- **Prüfungsmodus:** Kurzfälle · Normen- & Schemata-Drill · Eigene Notizen (.txt/.md/.pdf hochladen)
- **Meine Quellen:** Jede Person lädt eigene Gesetze, kantonale Erlasse und Entscheide hoch (PDF/.txt/.md, nur der Text wird in `sources` gespeichert). Gewählte Quellen gehen bei jeder Prüfung als Dokumente mit; Claude zitiert nur daraus und belegt jede Fundstelle mit einem wörtlichen Zitat, das der Server abgleicht (`verify.js`): ✓ belegt · ⚠ nicht belegt · sonst ungeprüft.
- **Bundesrecht an fedlex:** Fundstellen aus gängigen Bundesgesetzen (OR, ZGB, StGB, StPO, ZPO, SchKG, BV, BGFA … siehe `fedlex.js`) prüft der Server ohne Upload am geltenden Text auf fedlex.admin.ch: Gibt es den Artikel bzw. Absatz, ist er aufgehoben? Der Wortlaut wird angezeigt. Die Artikel werden in `fedlex_articles` zwischengespeichert und wöchentlich auf eine neue Fassung geprüft.
- **Sprechen:** Mikrofon-Taste gedrückt halten **oder Leertaste halten**, loslassen = senden.
- **Freisprechmodus:** Nach jeder Frage hört der Avatar automatisch zu; nach ~2,5 s Pause wird gesendet.
- **Stimme:** Dropdown oben rechts listet alle deutschen Systemstimmen (de-CH zuerst). Mit «Test» probehören.
  Tipp macOS: Unter *Systemeinstellungen → Bedienungshilfen → Gesprochene Inhalte → Systemstimme →
  Stimmen verwalten* lassen sich hochwertige («Premium»/«Erweitert») deutsche Stimmen laden.
- **Prüfungsprotokoll:** Rechts mit hervorgehobenen Normzitaten; oben die Referenzkarte «Normen & Fundstellen».
- **Prüfung beenden & Auswertung:** Strukturierte Rückmeldung (Stärken, verpasste Normen, Terminologie, Methodik).

## Technische Hinweise

- **Aussprache:** `client/src/lib/ttsNormalizer.js` wandelt nur für die Sprachausgabe Abkürzungen um
  (Art. → Artikel, Abs. → Absatz, lit. → Litera, i.V.m. → in Verbindung mit, BGE → B-G-E,
  «BGE 140 III 86» → «B-G-E 140 drei 86» …). Das Protokoll behält die Abkürzungen. Tests: `npm --prefix client run test:tts`.
- **Lippensynchronisation:** `SpeechSynthesis` liefert keinen Audio-Stream, daher kein AnalyserNode.
  Der Mund folgt den Wortgrenzen (`onboundary`, Silben geschätzt). Stimmen ohne Wortgrenzen-Events
  (z. B. Google-Netzstimmen in Chrome) erhalten eine prozedurale Mundbewegung. Für eine künftige
  Audio-Ausgabe steht `lipSync.attachAudio(audioElement)` (AnalyserNode) bereit.
- **Claude-Anbindung** (`supabase/functions/exam/index.ts`): strukturierte JSON-Ausgabe
  `{ spokenText, legalNotes, citations, expression }`, adaptives Denken mit `effort: "low"` für
  schnelle Antworten, Prompt-Caching, und serverseitige Refusal-Fallbacks (Beta), damit eine
  abgelehnte Anfrage automatisch auf einem Ersatzmodell weiterläuft. Der Verlauf jeder Sitzung liegt in
  `exam_sessions` (append-only, damit adaptives Denken über mehrere Züge gültig bleibt).
- Prompts: `supabase/functions/exam/prompts.js` (Schweizer Rechtsdeutsch, «ss» statt «ß»).

> KI-generierte Inhalte können Fehler enthalten. Normen und BGE-Fundstellen stets im Gesetz bzw. auf bger.ch prüfen.
