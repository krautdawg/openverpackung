## ADDED Requirements

### Requirement: Eine gespeicherte Summe
Das System MUSS (SHALL) Buchungen in ganzen Milligramm speichern und je Material, System und Zeitraum einmal auf drei Nachkommastellen Kilogramm runden, kaufmännisch, Hälfte weg von null. Diese gerundete Summe MUSS gespeichert werden. Systembogen und LUCID-Datei MÜSSEN sie lesen und DÜRFEN NICHT neu rechnen. 0,001 kg entspricht 1000 mg.

#### Scenario: Genau die Hälfte
- **WHEN** die Rohsumme 12500 mg ist
- **THEN** ist die gespeicherte Summe 0,013 kg, und die Buchung behält 12500 mg

#### Scenario: Negative Hälfte
- **WHEN** eine entschiedene Gutschrift die Rohsumme auf −12500 mg setzt
- **THEN** ist die gespeicherte Summe −0,013 kg

### Requirement: Jedes Kilogramm hat einen Ursprung
Das System MUSS (SHALL) jede Buchung an eine Auftragszeile, eine Sendung oder einen Bestandteil mit Quelle hängen. Eine Buchung ohne diesen Ursprung DARF NICHT entstehen. Die Anzeige einer Summe MUSS diese Ursprünge öffnen.

#### Scenario: Glas öffnen
- **WHEN** jemand die Summe 0,630 kg Glas öffnet
- **THEN** sieht sie die Aufträge und den Bestandteil, deren Milligramm diese Summe tragen

### Requirement: Fehlendes und Abweichendes bleibt draußen
Das System MUSS (SHALL) eine Buchung ohne Gewicht, eine unentschiedene Erstattung, ein anderes Zielland als `DE` und eine eingetippte Vertragsmenge, die von der gespeicherten Summe abweicht, aus beiden Dateien halten. Der Unterschied MUSS als offener Punkt sichtbar bleiben, bis eine Person ihn mit Grund entscheidet oder die Menge angleicht.

#### Scenario: Eingetippte Vertragsmenge
- **WHEN** die Person 0,020 kg Kunststoff einträgt und die gespeicherte Summe 0,018 kg ist
- **THEN** bleiben beide Dateien gesperrt, und der offene Punkt nennt 0,002 kg

### Requirement: Stückrechnung addiert
Das System MUSS (SHALL) eine Stückrechnung als neue Buchung hinzufügen. Sie DARF eine Wägung, die im Jahr schon steht, NICHT überschreiben und NICHT ersetzen.

#### Scenario: Deckel nachgerechnet
- **WHEN** im Jahr schon gewogenes Klebeband steht und jemand zehn Deckel als Stückrechnung hinzufügt
- **THEN** bleibt die Wägung, und die Deckel sind eine zusätzliche Buchung

### Requirement: Stichtag nicht raten
Das System MUSS (SHALL) fragen, welches Datum das Jahr bestimmt, wenn Bestelldatum und Versanddatum in verschiedenen Kalenderjahren liegen. Bis zur Antwort DARF die Buchung in keiner Jahresdatei stehen.

#### Scenario: Jahreswechsel
- **WHEN** die Bestellung 2026 und der Versand 2027 datiert ist und niemand das Jahr gewählt hat
- **THEN** bleibt die Zeile offen und fehlt in der Datei 2026 und in der Datei 2027
