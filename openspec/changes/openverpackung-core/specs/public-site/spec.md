## ADDED Requirements

### Requirement: Die App reicht nichts ein
Landingpage, App und Mails MÜSSEN (SHALL) unterlassen zu behaupten, die App lizenziere, registriere, melde an oder mache Verpackungen konform. Verboten sind insbesondere „Lizenz abschließen“, „wir melden Sie an“, „PPWR-konform“, „LUCID-geprüft“, „verkehrsfähig“ und ein Siegel aus der Registrierungsnummer. Erlaubt ist „Datei für den eigenen Upload“.

#### Scenario: Startseite
- **WHEN** die Landingpage auf Deutsch oder Englisch ausgeliefert wird
- **THEN** enthält sie keinen verbotenen Satz und nennt den MCP-Zugang

### Requirement: Kein gehosteter Preis
Das System MUSS (SHALL) im Interesse-Block und im Buchungs-Block keinen Eurobetrag nennen. Es DARF keinen Preis aus 28,90, 39, 17,79 oder 79 ableiten. Der Buchungs-Block erscheint nur, wenn `HOSTED_SIGNUP_URL` gesetzt ist.

#### Scenario: Interesse ohne Preis
- **WHEN** `HOSTED_SIGNUP_URL` leer ist
- **THEN** zeigt die Seite den Kontakt und keine Zahl in Euro

### Requirement: Demo ohne echte Daten
Das System MUSS (SHALL) im Demo-Modus eine erfundene Organisation mit Packungen, Aufträgen und offenen Punkten über die öffentliche API anlegen. Die zwei öffentlichen Zugänge bleiben Admin und Mitarbeit. Roh-Uploads bleiben in der Demo gesperrt. Die Demo DARF keine echte Systemnummer und kein LUCID-Passwort enthalten.

#### Scenario: Demo-Start
- **WHEN** eine abgemeldete Person die Demo öffnet
- **THEN** sieht sie die zwei Zugänge und einen Hinweis, dass die Mengen erfunden sind
