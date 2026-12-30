Die Lanes folgen design.md Abschnitt 8. L0 läuft allein und hinterlässt die Suite grün. l1 bis l5 laufen parallel, jede in einem eigenen Worktree, und schreiben nur die eigenen Dateien. L6 läuft allein zuletzt. Vor der Übergabe führt jede Lane `npm run typecheck`, `npm run lint` und ihre Vitest-Dateien mit `--maxWorkers=2` nacheinander aus, jede schwere Prüfung unter `flock ~/Desktop/SaaSKiller/ops/.heavy.lock`. Eine Änderung außerhalb der eigenen Dateien steht in `HANDOFF-<lane>.md`. Aussehen kommt nicht aus dieser Änderung. Kleine Commits, kein Push.

## 1. L0 Grundlage

- [ ] 1.1 Datenbanken `openverpackung_test` und `openverpackung_e2e` in `tests/helpers.ts` und `playwright.config.ts`. Paketname. Keine Farbe, kein Logo.
- [ ] 1.2 Migration `1000_packaging.sql` genau wie design.md Abschnitt 1. Keine Chassis-Migration ändern. Typen in `src/server/db.ts`.
- [ ] 1.3 `policy.ts` und `src/shared/access.ts`: Module `packaging` und `reports`, `AGENT_HIDDEN_PATHS`, `AUDIT_MODULES`. `MFA_MODULES` bleibt leer.
- [ ] 1.4 `round.ts`, `sum.ts`, `codes.ts`, `book.ts` mit den Fällen aus Abschnitt 9, einschließlich 12500 mg zu 0,013 kg und der Ablehnung von 60000 im Jahr 2027.
- [ ] 1.5 Jede Datei der Lane-Tabelle als Stub (501 `not-built`), registriert in `app.ts` und `App.tsx`. Navigation, Übersicht, Zähler in `access.ts`.
- [ ] 1.6 Idempotenz, `Countable`, Import-Verwurf der Namensspalten als leere Funktion mit Test, Haltedauer-Haken ohne kurze Löschung.
- [ ] 1.7 `foundation.test.ts`: jede Datenbankregel einmal, Rundung, kein `person_id`, Operation-IDs gleich der Tabelle in Abschnitt 2. Volle Vitest-Suite und `openspec validate --all --strict`.

## 2. l1 Packungen und Beteiligung

- [ ] 2.1 Profil, zwei Rollen, Registrierungsnummer ohne Siegel, System mit Muster und leerem Feld.
- [ ] 2.2 Packungen, Bestandteile, Quelle, neues Gewicht schreibt alte Buchungen nicht um. Codes je Jahr.
- [ ] 2.3 Hilfsliste der System-IDs nur mit Quelle und Lesedatum, keine erfundenen Nummern.
- [ ] 2.4 e2e `30-packs`.

## 3. l2 Aufträge

- [ ] 3.1 Import nach Spaltennamen, Folgezeile übernimmt Land und Datum, Namensspalten weg, Vorschau, Warnung bei bekannter Nummer, Rücknahme.
- [ ] 3.2 Eine Versandpackung je gezählter deutscher Sendung. Erstattung und Ausland werden offene Punkte, keine Buchungen.
- [ ] 3.3 e2e `31-orders` mit der Beispieltabelle, noch ohne Becher-Wägung.

## 4. l3 Mengen

- [ ] 4.1 Buchungen über `writeBooking`, Ursprung Pflicht, Milligramm eingefroren.
- [ ] 4.2 Offene Punkte entscheiden, Jahresfrage, eingetippte 0,020 gegen 0,018 sperrt beide Dateien.
- [ ] 4.3 Stückrechnung addiert und lässt die Wägung stehen.
- [ ] 4.4 e2e `32-ledger`.

## 5. l4 Dateien

- [ ] 5.1 XML und Bogen aus `report_line`, BOM, Komma, drei Stellen, Typ `V`, Version `1.0`, kein HMM1, keine Registrierungsnummer im XML.
- [ ] 5.2 HNM1 ohne Vollmeldung abgelehnt. Vollmeldung sagt, dass sie ersetzt. Ausgabe friert ein.
- [ ] 5.3 Bestätigung nur durch eine Person im Browser. Agent erhält 403.
- [ ] 5.4 e2e `33-reports` mit 0,630, 0,360, 0,018 und 0,013.

## 6. l5 Termine und Ordner

- [ ] 6.1 Vorjahr gegen 10 Tonnen, genau 10 Tonnen ist der Spiegelweg, unbekannte Masse bleibt unklar, keine Tageszahl.
- [ ] 6.2 Schwellen 80, 50 und 30, „weniger als“, Anzeige ohne Testat. 15. Mai, 31. Dezember, 1. Juni. Keine abgelaufene Übergangsfrist.
- [ ] 6.3 Ordner über die Chassis-Dateien, Beleg, `retain_until`, keine erzeugte Erklärung.
- [ ] 6.4 e2e `34-duties`.

## 7. L6 Integration

- [ ] 7.1 Lanes mergen, Handoffs anwenden, Stubs weg. Keine Route antwortet 501.
- [ ] 7.2 `acceptance.test.ts` und `e2e/39-whole-job.spec.ts` mit dem Rechenbeispiel aus Abschnitt 9, geparste Werte, Becher-Ursprung, #1002 und #1004 fehlen.
- [ ] 7.3 Demo, Landingpage in beiden Sprachen, kein verbotener Satz, kein Eurobetrag, Angebot nur hinter `HOSTED_SIGNUP_URL`.
- [ ] 7.4 Plugin, `agents.mcp.productGuide`, README, Anleitung. Arbeitsname als Arbeitsname kennzeichnen.
- [ ] 7.5 Volle Prüfungen, Angriffssuite, `openspec validate --all --strict`.
