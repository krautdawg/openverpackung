# Anleitung

Für einen kleinen Versand in Deutschland, der Mengen festhalten und eine Datei vorbereiten will. Fett gedruckte Wörter stehen so in der Oberfläche. Die englische Fassung ist [guide.md](guide.md). Installation: [operations.md](operations.md).

OpenVerpackung ist ein Arbeitsname und noch nicht veröffentlicht. Es gibt keinen gehosteten Preis und keine öffentliche Demo.

Die App lizenziert keine Verpackung, meldet niemanden an und macht keine Packung zulässig. Sie speichert kein Passwort für ein Register und ruft keins auf. Die Datei lädst Du selbst hoch.

## 1. Einrichten

1. Leg die Organisation an. Unter **Einstellungen → Sicherheit** steht **Sehr empfohlen, am einfachsten mit einem Passkey.** Der Knopf heißt **Passkey hinzufügen**. Ohne zweiten Faktor steht dort: **Bis dahin bestätigst Du wichtige Aktionen mit Deinem Passwort.**
2. **Einstellungen → Verpackung.** Zwei Angaben, getrennt. Die App vergibt keine Rolle.
   - **Hersteller, erweiterte Herstellerverantwortung:** **festgehalten: ja**, **festgehalten: nein** oder **unklar**.
   - **Erzeuger, PPWR:** dieselben drei Werte.
   - **unklar** ist nicht „nicht verpflichtet“.
3. **Registrierungsnummer:** nur der eingetippte Text. Daneben steht: **Die Nummer belegt die Registrierung nicht als Systembeteiligung. Die App hat nichts eingereicht.**
4. **System eintragen.** **Systembetreiber-ID:** zwei Großbuchstaben und dreizehn Ziffern aus dem Vertrag. Das Feld bleibt leer, bis Du sie einträgst. **Registrierungsnummer am System** steht nur zum Vergleichen. Sie ist kein Feld der LUCID-Datei.
5. **Standard-Versandpackung** oder **keine**. **Nur vorbeteiligte Serviceverpackung festgehalten** speichert den Haken. Er ist keine Freistellung.

## 2. Eine Packung wiegen

1. **Packungen**, dann **Packung anlegen**. **Art** ist **Produktpackung** oder **Versandpackung**. **Artikelnummer** ist der Text, an dem Du die Packung wiedererkennst.
2. **Wägung hinzufügen.** Felder: **Teil**, **Materialcode**, **Gramm**, **Datum**, **Quelle**.
3. **Quelle** ist **gewogen** oder **Lieferantenblatt**. **ohne Quelle** zählt nicht. Der Hinweis lautet: **Eine leere Quelle kann nicht zählen. Eine neue Zeile überschreibt die alte nicht.**
4. Gramm mit Komma und höchstens drei Stellen, zum Beispiel `180,000`. Sonst: **Gramm mit Komma und höchstens drei Stellen, zum Beispiel 180,000.**
5. Der Code hängt am Jahr des Datums. In der Liste: **60000 Getränkekarton, bis 2026** und **68000 Flüssigkeitskarton, ab 2027**. **50000 Kunststoffe**. `39000`, `49000` und `79000` stehen nicht in der Liste.

## 3. Aufträge einlesen

1. **Einlesen.** Die Einleitung lautet: **Die Liste wird an den Spaltennamen gelesen, nicht an der Spaltennummer.**
2. **Datei** wählen, dann **Vorschau**. **Zuordnung** gilt beim nächsten Mal. Unbekannte Spalten ordnest Du zu, oder **nicht übernehmen**.
3. Namen, E-Mail, Telefon und Straße werden vor dem Speichern verworfen. Menge, **SKU**, Land und Datum bleiben.
4. **Übernehmen** schreibt die Aufträge. Eine gezählte deutsche Sendung zählt einmal. In der Liste steht **eine Sendung** oder **nicht gebucht**.
5. Eine bekannte Nummer warnt: **Auftrag {number} ist schon importiert. Die alte Buchung bleibt.**
6. **Übernahme zurücknehmen** geht, solange keine ausgegebene Meldung eine Buchung aus diesem Einlesen enthält.
7. Liegen Bestelltag und Versandtag in verschiedenen Jahren, steht: **Bestelltag und Versandtag liegen in verschiedenen Jahren. Der Auftrag wird gespeichert und nicht gebucht.** Die App rät das Jahr nicht.
8. **Keine Shop-Verbindung. Die Datei bleibt bei Dir.**

Einen einzelnen Auftrag legst Du unter **Aufträge** mit **Auftrag anlegen** und **Anlegen** an.

## 4. Offene Punkte und Mengen

1. **Offene Punkte.** Solange ein Punkt die Ausgabe sperrt, gibt es keine Datei. Arten in der Liste: **Erstattung offen**, **Ausland oder Zielland offen**, **Code gilt nicht**, **Menge weicht ab**.
2. In der Liste steht **Ausland oder Zielland offen**. Die Schnittstelle lehnt ein Buchen ab mit: **Ein anderes Zielland bleibt in beiden Dateien draußen.**
3. **Mengen** zeigt je Material eine Zeile. Die Milligramm werden addiert und einmal gerundet, auf ein Tausendstel Kilogramm, die Hälfte von null weg. `12500` mg werden `0,013`. Eine Nullzeile fehlt.
4. Bogen und XML lesen diesen gespeicherten Text. Sie rechnen nicht noch einmal.

## 5. Meldungen

1. **Meldungen.** Ohne System steht: **Zuerst ein System eintragen. Ohne Systemkennung gibt es keine Datei.** Auf dieser Seite heißt das Feld **Systemkennung**. In den Einstellungen heißt es **Systembetreiber-ID**.
2. **Entwurf anlegen.** **Art:** **Planmenge**, **Jahresabschluss**, **Nachtrag** oder **Abzug**. Beide Tage des Zeitraums liegen im selben Kalenderjahr.
3. **HPM1, HJM1 und HAM1 ersetzen im offenen Fenster eine vorhandene Meldung.** **HNM1 addiert zur vorhandenen Meldung und darf negativ sein.**
4. **Ich wähle diese Art ausdrücklich.** Dann **Ausgabe bestätigen**. Der Hinweis: **Die Datei entsteht erst nach dieser Bestätigung im Browser. Ein Agent kann das nicht.**
5. Danach **Systembogen ansehen** und **LUCID-Datei herunterladen**. Neben der **Systemkennung** steht die **Registrierungsnummer**, **nicht eingetragen** wenn sie fehlt. In der XML steht sie nicht.
6. Der Hinweis steht so in der Oberfläche, auch auf Deutsch: **You upload the file in your own session. The app does not file.** Darunter: **Die App lädt die Datei nicht zu LUCID oder zu einem System hoch.**
7. **Keine Lizenz. Keine Registrierung. Keine Konformität. Die App testiert nicht.**

Version 1 schreibt die unterjährige Datei nicht. Der Text dazu: **Version 1 schreibt die unterjährige Meldung nicht. Anleitung und Schema kennen HMM1. Das ist keine Ablehnung durch das Schema.**

## 6. Termine und Ordner

**Termine** zeigt Fristen aus der gelesenen Übersicht. Die Einleitung: **Die App meldet nicht und reicht nichts ein.**

**Vorjahresmasse, Tonnen** speicherst Du mit **Vorjahresmasse speichern**. Leer lassen, wenn die Masse unbekannt ist. Dann bleibt der Zeitpunkt unklar. Das ist nicht der Weg unter 10 Tonnen.

**Ordner:** **Technische Dokumentation**, **Unterschriebene Erklärung**, **Lieferantenblatt**. Knopf: **Datei an die Packung hängen**. **Die App erzeugt keine Konformitätserklärung und sagt nicht, dass eine Packung konform ist.**

## 7. Deine Daten mitnehmen

**Einstellungen → Gesamtexport**, Knopf **Gesamtexport erstellen**. Die XML der Meldung liegt nicht in der Dateiablage, damit sie nicht mit einem Personenexport vermischt wird.

## Wörter und Namen in der Schnittstelle

Die Oberfläche sagt es so. Ein Assistent ruft denselben Schritt unter `/api/v1` auf.

| In der Oberfläche | In der Schnittstelle |
|---|---|
| Packungen, Packung anlegen | `GET /packs`, `POST /packs` |
| Wägung hinzufügen | `POST /packs/:id/components` |
| Einlesen, Vorschau, Übernehmen | `POST /imports`, `POST /imports/:id/commit` |
| Übernahme zurücknehmen | `POST /imports/:id/undo` |
| Aufträge | `GET /orders`, `POST /orders` |
| Mengen | Jahrbuch unter `/ledger` |
| Offene Punkte | `/open-points` |
| Meldungen, Entwurf anlegen | `GET /reports`, `POST /reports` |
| Ausgabe bestätigen | `POST /reports/:id/confirm`, nur im Browser |
| Systembogen ansehen | `GET /reports/:id/sheet` |
| LUCID-Datei herunterladen | `GET /reports/:id/xml` |
| Einstellungen → Verpackung | `/packaging-profile`, `/packaging-systems` |
| Ordner | Datei an `/packs/:id/files` |

Ein Assistent sieht Einlesen und das Bestätigen der Ausgabe nicht. Die Pfade stehen in `AGENT_HIDDEN_PATHS`.

## Grenzen und die genaue Meldung

| Grenze | Meldung | Was Du tust |
|---|---|---|
| Systembetreiber-ID hat nicht zwei Großbuchstaben und dreizehn Ziffern | Die Systembetreiber-ID muss zwei Großbuchstaben und dreizehn Ziffern haben. | Die ID aus dem Vertrag eintragen. Die App setzt keine ein. |
| Materialcode passt nicht zum Jahr | Dieser Materialcode gilt in diesem Jahr nicht. | 60000 bis 2026, 68000 ab 2027. |
| Unterjährige Art | Die unterjährige Meldung schreibt Version 1 nicht. | Die Datei nicht von der App erwarten. HMM1 bleibt draußen. |
| Unbekannte Art | Diesen Meldungstyp gibt es nicht. | Planmenge, Jahresabschluss, Nachtrag oder Abzug wählen. |
| Keine Menge in der Datei | Es gibt keine Menge, die in die Datei gehört. | Offene Punkte schließen. Eine Nullzeile wird nicht geschrieben. |
| Zeichen außerhalb Latin-1, Latin-2 und Latin-3 | Die LUCID-Datei nimmt dieses Zeichen nicht auf. | Den Namen kürzen oder umschreiben. |
| Datei an einer Packung über 20 MiB | Kein eigener Satz in der Oberfläche. Die Grenze ist `MAX_FILE_BYTES` in `src/shared/documents.ts`. | Eine kleinere Datei an den Ordner hängen. |
| MCP-Anruf über 64 KiB | Kein eigener Satz in der Oberfläche. Die Grenze steht in `src/server/agents/mcp.ts`. | Den Aufruf kürzen. |
| Menge ohne drei Nachkommastellen | Die Menge braucht drei Nachkommastellen und ein Komma. | Zum Beispiel `0,018` schreiben. |
| Anderes Zielland buchen wollen | Ein anderes Zielland bleibt in beiden Dateien draußen. | Die Zeile sichtbar lassen. Nicht in die deutsche Datei ziehen. |
| Übernahme zurücknehmen nach Ausgabe | Die Rücknahme geht nicht. Die Buchung steckt in der ausgegebenen Meldung {report}. | Die ausgegebene Meldung behalten. Die Buchung nicht still zurückdrehen. |

Keine dieser Meldungen heißt, dass eine Behörde die Datei angenommen hat.

## Was die App nicht tut

Sie lizenziert keine Verpackung, registriert niemanden, reicht keine Meldung ein, schreibt keine Konformitätserklärung und sagt nicht, dass eine Packung zulässig ist. Ein Haken bei der Serviceverpackung ist keine Freistellung. Eine Registrierungsnummer ist kein Siegel.

## Etwas fehlt oder ist unklar?

Schreib ein [Issue](https://github.com/krautdawg/openverpackung/issues/new/choose), sobald das Repository existiert. Es ist noch nicht angelegt. Keine echten Kundennamen, keine Zugangsdaten. Die Formulare fragen: **Wie hast Du uns gefunden, und was nutzt Du heute?**
