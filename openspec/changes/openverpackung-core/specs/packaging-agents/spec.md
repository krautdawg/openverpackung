## ADDED Requirements

### Requirement: Agenten sehen das Mengenbuch, nicht den Upload
Das System MUSS (SHALL) die fachlichen Lese- und Schreibrouten als MCP-Werkzeuge anbieten, mit den Rechten der verbundenen Person. Der erste Aufruf bleibt `getAuthMe`. Roh-Uploads, die Bestätigung einer Ausgabe und der Byte-Abruf der Datei DÜRFEN KEINE Werkzeuge sein. Ein Agent DARF kein LUCID-Passwort erfragen oder speichern und DARF nichts einreichen.

#### Scenario: Import als Datei
- **WHEN** ein Agent den Roh-Upload des Imports aufruft
- **THEN** ist das kein Werkzeug, und die Aufträge lassen sich nur als geprüfte JSON-Zeilen ohne Kundennamen anlegen

#### Scenario: Protokoll
- **WHEN** ein Agent eine Buchung anlegt
- **THEN** nennt das Protokoll „Agent:“ und den Namen der Person

### Requirement: Ausgabe nur nach Bestätigung im Browser
Das System MUSS (SHALL) die Bestätigung der Jahresdatei einer Person im Browser vorbehalten (`requirePerson` und frische Step-up-Bestätigung). Ein Agent darf die schon bestätigte Datei nicht selbst bestätigen. Die Produktanleitung MUSS sagen, dass die Person hochlädt.

#### Scenario: Bestätigung als Werkzeug
- **WHEN** die Werkzeugliste eines Tokens geladen wird
- **THEN** fehlt die Bestätigungsroute
