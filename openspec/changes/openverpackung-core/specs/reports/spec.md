## ADDED Requirements

### Requirement: Dieselben Kilogramm in beiden Dateien
Das System MUSS (SHALL) Systembogen und LUCID-Datei aus denselben gespeicherten Summen erzeugen. Ein Kilogramm, das nur in einer Datei stünde, DARF NICHT entstehen. Die App MUSS sagen, dass die Dateien gleich sind. Sie DARF NICHT sagen, die Verpackung sei lizenziert, registriert oder konform.

#### Scenario: Ausgabe des Rechenbeispiels
- **WHEN** das Rechenbeispiel aus design.md ausgegeben wird
- **THEN** zeigen Bogen und XML 0,630 kg, 0,360 kg, 0,018 kg und 0,013 kg für 10000, 20000, 50000 und 68000

### Requirement: LUCID-Datei nur im Schema, ohne unterjährigen Code
Das System MUSS (SHALL) die XML-Datei als UTF-8 mit BOM schreiben, Schnittstellenversion `1.0`, Verpackungsart nur `V`, Masse mit Dezimalkomma und drei Nachkommastellen, Zeitraum in einem Kalenderjahr. Es MUSS HPM1, HJM1, HNM1 und HAM1 anbieten. Es DARF HMM1 in Version 1 NICHT schreiben, weil die Produktdatei die unterjährige Datei ausnimmt, nicht weil das Schema ihn ablehnt. Das Muster `H[PMJNA]M1` akzeptiert HMM1. Es DARF HHM1 NICHT als Ersatz raten. Eine Nullmenge DARF entfallen. Die Registrierungsnummer DARF KEIN Element sein.

#### Scenario: Unterjährige Meldung
- **WHEN** jemand eine unterjährige Meldung erzeugen will
- **THEN** entsteht keine Datei, und der Hinweis sagt, dass Version 1 die unterjährige Meldung nicht schreibt, obwohl Anleitung und Schema HMM1 kennen

#### Scenario: Nachtrag ohne vorherige Meldung
- **WHEN** jemand HNM1 wählt und für den Zeitraum keine ausgegebene Vollmeldung vorliegt
- **THEN** lehnt das System ab, weil ein Nachtrag addiert und nichts da ist, zu dem er addieren könnte

### Requirement: Vollmeldung ersetzt nicht still, Nachtrag addiert
Das System MUSS (SHALL) vor HPM1, HJM1 und HAM1 sagen, dass sie im offenen Fenster eine vorhandene Meldung ersetzen, und vor HNM1, dass er addiert und negativ sein darf. Es DARF eine Art NICHT in die andere umdeuten. HAM1 MUSS die von der Person bestätigten gespeicherten Summen enthalten und DARF NICHT das Negative einer früheren Datei erfinden.

#### Scenario: Falsche Art
- **WHEN** die Person eine Ersatzmeldung braucht und HNM1 wählt
- **THEN** zeigt das System, dass die Mengen addiert würden, und schreibt die Datei erst nach ausdrücklicher Wahl

### Requirement: Ausgabe braucht eine Person
Das System MUSS (SHALL) eine Jahresdatei erst ausgeben, wenn eine Person sie im Browser frisch bestätigt hat. Dieselbe Sperre MUSS für einen Agenten gelten. Die App lädt die Datei NICHT zu LUCID oder zu einem System hoch.

#### Scenario: Agent ohne Bestätigung
- **WHEN** ein Agent die Datei abruft, ohne dass die Person sie bestätigt hat
- **THEN** antwortet das System mit 403 und legt keine Datei an

### Requirement: Eine ausgegebene Meldung bleibt stehen
Das System MUSS (SHALL) die Summen einer ausgegebenen Meldung einfrieren. Eine spätere Buchung DARF diese Datei NICHT ändern. Sie kann nur in einer neuen Meldung stehen.

#### Scenario: Buchung nach der Ausgabe
- **WHEN** nach der Ausgabe eine weitere Buchung hinzukommt
- **THEN** bleibt die ausgegebene Datei unverändert
