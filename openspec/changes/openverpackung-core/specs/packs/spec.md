## ADDED Requirements

### Requirement: Gewicht nur mit Quelle
Das System MUSS (SHALL) je Bestandteil Gramm, Materialcode, Quelle und Gültig-ab speichern. Die Quelle ist `weighed`, `supplier_sheet` oder leer. Eine leere Quelle DARF KEINE Buchung erzeugen. Eine Schätzung ohne Beleg ist kein Gewicht.

#### Scenario: Becher ohne Quelle
- **WHEN** ein Bestandteil 12,500 g und eine leere Quelle hat
- **THEN** erzeugt der Import keine Buchung und einen offenen Punkt „Gewicht fehlt“

### Requirement: Ein neues Gewicht schreibt das Jahr nicht um
Das System MUSS (SHALL) das Gewicht in der Buchung einfrieren. Eine spätere Änderung des Stammgewichts DARF gespeicherte Buchungen NICHT ändern. Sie gilt erst ab ihrem Gültig-ab für neue Buchungen.

#### Scenario: Karton neu gewogen
- **WHEN** der Karton nach einer Buchung von 180 g auf 190 g geändert wird
- **THEN** behält die alte Buchung 180 g, und nur neue Sendungen nehmen 190 g

### Requirement: Materialcode hängt am Meldejahr
Das System MUSS (SHALL) für Meldejahre 2019 bis 2026 die Codes 10000, 20000, 30000, 40000, 50000, 60000, 70000 und 80000 zulassen und 68000 ablehnen. Ab 2027 MUSS es 68000 für Flüssigkeitskartons zulassen und 60000 ablehnen. Codes nur der Verpackungsverordnung (39000, 49000, 79000) MUSS es für diese Jahre ablehnen, auch wenn das XSD sie aufzählt. Jahre vor 2019 sind nicht Teil von Version 1.

#### Scenario: Getränkekarton 2027
- **WHEN** jemand für 2027 den Code 60000 speichert
- **THEN** lehnt das System ab und nennt 68000

#### Scenario: Flüssigkeitskarton 2026
- **WHEN** jemand für 2026 den Code 68000 speichert
- **THEN** lehnt das System ab und nennt 60000
