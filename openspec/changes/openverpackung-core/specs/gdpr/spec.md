## ADDED Requirements

### Requirement: Mengen ohne Kundennamen
Das System MUSS (SHALL) Aufträge, Sendungen, Buchungen und Meldungen ohne Name, E-Mail, Telefon und Straße der Endkundinnen rechnen und speichern können. Spalten dieser Art MUSS der Import vor dem Speichern verwerfen. Keine dieser Tabellen DARF `person_id` tragen. Sie gehören deshalb nicht in `ART15_TABLES`.

#### Scenario: Shopdatei mit Name
- **WHEN** eine Importdatei eine Spalte E-Mail enthält
- **THEN** wird die Menge gespeichert und die E-Mail nicht

### Requirement: Nachweise nicht kurz löschen
Das System MUSS (SHALL) Lieferantenblätter, eingefrorene Gewichte und ausgegebene Dateien als Belege halten und sie nicht als `temporary` markieren. Ist die Erzeuger-Angabe `recorded_yes` und die Packung als wiederverwendbar festgehalten, MUSS `retain_until` mindestens zehn Jahre ab dem Jahr der Buchung liegen, sonst mindestens fünf; ist die Art unklar, zehn Jahre. Das ist eine Haltedauer der App, damit sie nicht zu früh löscht, und keine Aussage, die Packung sei wiederverwendbar. Eine gesetzliche Frist nur für die Kopie der LUCID-Meldung ist in den gelesenen Paragraphen nicht genannt.

#### Scenario: Aufräumen
- **WHEN** die nächtliche Bereinigung läuft
- **THEN** bleibt ein Lieferantenblatt mit `retain_until` in der Zukunft erhalten
