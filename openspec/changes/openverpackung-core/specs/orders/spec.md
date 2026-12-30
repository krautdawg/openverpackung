## ADDED Requirements

### Requirement: Import ohne Kundendaten
Das System MUSS (SHALL) eine Auftragstabelle nach Spaltennamen lesen und die Zuordnung merken. Es DARF Name, E-Mail, Telefon und Straße NICHT speichern, auch wenn die Datei sie enthält. Leere Folgezeilen derselben Auftragsnummer MÜSSEN Land und Datum der ersten Zeile übernehmen. Eine leere Menge oder ein unlesbares Datum MUSS in die Fehlerliste und DARF NICHT geraten werden.

#### Scenario: Zweite Zeile ohne Land
- **WHEN** die zweite Zeile von Auftrag `#1001` kein Land hat
- **THEN** gilt das Land der ersten Zeile, und kein Kundenname wird gespeichert

#### Scenario: Dieselbe Auftragsnummer erneut
- **WHEN** eine Datei eine schon importierte Auftragsnummer enthält
- **THEN** warnt die Vorschau und überschreibt die alte Buchung nicht von selbst

### Requirement: Eine Versandpackung je gezählter deutscher Sendung
Das System MUSS (SHALL) je gezählter deutscher Sendung eine Versandpackung ansetzen, bis die Person eine andere Packung oder eine andere Zahl festhält. Das ist eine Produktregel, keine gefundene gesetzliche Stückregel. Eine Sendung ohne entschiedenes Zielland bleibt offen.

#### Scenario: Zwei Zeilen, eine Sendung
- **WHEN** Auftrag `#1001` zwei Artikelzeilen und das Land `DE` hat
- **THEN** zählt die Versandpackung einmal, nicht je Zeile

### Requirement: Erstattung ist kein stilles Null
Das System MUSS (SHALL) einen Finanzstatus `refunded` als offenen Punkt speichern. Es DARF daraus NICHT schließen, die Verpackung sei nicht bereitgestellt worden, und DARF KEINE negative Buchung anlegen, bevor eine Person entscheidet, dass die Verpackung nicht herausgegangen ist oder unbenutzt zurückkam.

#### Scenario: Erstatteter Auftrag
- **WHEN** Auftrag `#1004` den Status `refunded` hat
- **THEN** fehlt er in beiden Dateien und steht als unentschiedene Erstattung in den offenen Punkten

### Requirement: Vorschau und Rücknahme
Das System MUSS (SHALL) vor dem Speichern eine Vorschau und eine Fehlerliste zeigen und einen ganzen Import zurücknehmen können, solange keine Buchung daraus in einer schon ausgegebenen Meldung steckt.

#### Scenario: Rücknahme nach Ausgabe
- **WHEN** eine Buchung des Imports in einer ausgegebenen Meldung steckt
- **THEN** lehnt die Rücknahme ab und nennt die Meldung
