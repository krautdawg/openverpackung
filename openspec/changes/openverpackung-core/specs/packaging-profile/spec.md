## ADDED Requirements

### Requirement: Rolle wird festgehalten, nicht entschieden
Das System MUSS (SHALL) Hersteller im Sinne der erweiterten Herstellerverantwortung und Erzeuger im Sinne der PPWR als zwei getrennte Angaben speichern, je eine von `recorded_yes`, `recorded_no` oder `unknown`. `unknown` DARF NICHT als „nicht verpflichtet“ angezeigt werden. Die App DARF die Rolle NICHT selbst vergeben.

#### Scenario: Unbekannte Rolle
- **WHEN** beide Angaben `unknown` sind
- **THEN** zeigt die Übersicht „unklar“ und keinen Satz, die Person sei nicht verpflichtet

#### Scenario: Serviceverpackung angehakt
- **WHEN** die Person festhält, sie habe nur vorbeteiligte Serviceverpackung
- **THEN** speichert das System den Haken und behandelt ihn nicht als Freistellung

### Requirement: Registrierungsnummer ist kein Nachweis
Das System MUSS (SHALL) eine von der Person eingetippte Registrierungsnummer als Text speichern. Es DARF sie NICHT als Lizenz, Prüfung oder Verkehrsfreigabe darstellen und DARF sie NICHT in die LUCID-XML schreiben. Ein LUCID-Passwort DARF es NICHT geben, weder als Feld noch als Geheimnis.

#### Scenario: Nummer auf der Übersicht
- **WHEN** eine Nummer gespeichert ist
- **THEN** steht daneben, dass sie die Registrierung nicht als Systembeteiligung belegt und dass die App nichts eingereicht hat

### Requirement: Ein System, ein zweites blockiert den Abschluss
Das System MUSS (SHALL) die vom Nutzer eingetragene Systembetreiber-ID prüfen (`zwei Großbuchstaben und 13 Ziffern`) und keine ID erfinden. Steht mehr als ein System im Jahr, MUSS (SHALL) der Export beider Dateien verweigert werden, bis jede Buchung einem System zugeordnet ist. Die Liste aus der XML-Anleitung vom 12. August 2026 ist eine Hilfe mit Quelle und Lesedatum, keine geschlossene gesetzliche Liste.

#### Scenario: Platzhalter ist keine Vorgabe
- **WHEN** jemand ein System neu anlegt
- **THEN** ist das Feld leer, und `DE0000000000001` steht nicht als Vorschlag darin

#### Scenario: Zweites System
- **WHEN** ein zweites System im selben Jahr steht und eine Buchung keinem System zugeordnet ist
- **THEN** lehnt der Export ab und nennt die offene Zuordnung

### Requirement: Deutschland ist eine Arbeitsannahme
Das System MUSS (SHALL) die deutsche Datei nur aus Sendungen mit Zielland `DE` bauen. Ein anderes Zielland MUSS sichtbar bleiben und DARF NICHT stillschweigend verschwinden. „Nur Deutschland“ MUSS als Arbeitsannahme gekennzeichnet sein, nicht als Entscheidung von Tim.

#### Scenario: Sendung nach Frankreich
- **WHEN** eine Sendung das Zielland `FR` hat
- **THEN** fehlt sie in beiden Dateien und steht in der Liste der offenen Punkte mit dem Grund Ausland
