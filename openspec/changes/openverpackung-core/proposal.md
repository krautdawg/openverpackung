## Why

Kleine Shops, Marktplatzhändler und Hersteller, die Verpackungen erstmals in Deutschland bereitstellen, haben Aufträge in Stück und müssen dieselben Kilogramm an ein System und an LUCID melden. Weicht eine der beiden Dateien ab, oder steht ein Kilogramm ohne Auftrag oder Wägung darin, ist das Mengenbuch gescheitert. Die App reicht nichts ein und erklärt nichts für konform.

## What Changes

- **Mengenbuch:** Buchungen in Milligramm, eine Rundung je Materialsumme, dieselbe gespeicherte Summe im Systembogen und in der LUCID-Datei. Jedes Kilogramm zeigt auf einen Auftrag oder eine gewogene Packung.
- **Offene Punkte:** Fehlendes Gewicht, unentschiedene Erstattung, Ausland, abweichende eingetippte Vertragsmenge und ein unklarer Stichtag bleiben aus beiden Dateien.
- **Packungen und Aufträge:** Gewichte mit Quelle und Gültig-ab, Import ohne Kundennamen, Stückrechnung addiert und überschreibt keine Wägung.
- **Dateien:** Systembogen und XML nur für HPM1, HJM1, HNM1 und HAM1. Kein unterjähriger Typcode. Ab 2027 ist Flüssigkeitskarton 68000, nicht 60000.
- **Termine und Ordner:** 10 Tonnen ändern den Zeitpunkt, nicht die Pflicht. Schwellen nur als Anzeige. Ordner für mitgebrachte Nachweise, keine erzeugte Konformitätserklärung.
- **BREAKING:** Die eingebauten Rollen bekommen die Module `packaging` und `reports`. Navigation und Übersicht des Chassis werden auf das Mengenbuch umgestellt.

### Nicht in dieser Änderung

Anmeldung bei LUCID, Systemvertrag, Bevollmächtigter, anderes Land als Arbeitsannahme, Gebührentabelle, gehosteter Preis, Live-Shop, Vollständigkeitserklärung, Zulassung nach § 19, Produktpass, erzeugte Konformitätserklärung, unterjähriger Typcode.

## Capabilities

### New Capabilities

- `packaging-profile`: Rolle, Registrierungsnummer, System, Deutschland als Arbeitsannahme
- `packs`: Packungen, Bestandteile, Materialcodes je Jahr, eingefrorene Gewichte
- `orders`: Aufträge, Sendungen, Import ohne Personendaten
- `ledger`: Buchungen, gespeicherte Summe, offene Punkte, Stückrechnung
- `reports`: Systembogen und LUCID-XML aus derselben Summe
- `duties`: Fristen, Schwellen, Ordner
- `packaging-agents`: Grenzen für Agenten
- `public-site`: Landingpage, Demo, verbotene Aussagen

### Modified Capabilities

- `roles-and-audit`: Module `packaging` und `reports` in den eingebauten Rollen
- `platform`: Navigation, untere Leiste, Übersicht, Demo-Inhalt
- `gdpr`: Import ohne Kundennamen, keine kurze Löschfrist für Nachweise

## Impact

- **Modulrechte:** `packaging` und `reports`. Export einer Jahresdatei braucht eine Bestätigung durch eine Person, auch über MCP.
- **Audit:** `profile.updated`, `system.recorded`, `pack.created`, `pack.weighed`, `order.imported`, `booking.added`, `open_point.decided`, `report.exported`, `duty.recorded`. Kein LUCID-Passwort, keine Kundennamen im Diff.
- **DSGVO:** Auftrags- und Packungstabellen haben kein `person_id`. Der Import verwirft Namen, E-Mail, Telefon und Straße, bevor etwas gespeichert wird. Art. 15 bleibt bei den Chassis-Tabellen. Nachweise werden nicht nach einem kurzen eigenen Datum gelöscht.
- **Code:** Migration ab `1000`, keine Änderung einer Chassis-Migration. Routen unter `src/server/routes/verpackung/`, Logik unter `src/server/verpackung/`, Seiten unter `src/web/pages/verpackung/`.
- **Abhängigkeiten:** keine neuen.
- **Name:** OpenVerpackung und `openverpackung` sind Arbeitsnamen, nicht Tims Entscheidung. Kein gehosteter Preis.
