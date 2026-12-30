## ADDED Requirements

### Requirement: Zehn Tonnen ändern den Zeitpunkt
Das System MUSS (SHALL) die Masse des Vorjahres mit 10 Tonnen vergleichen, nicht den Plan des laufenden Jahres. Unter 10 Tonnen, einschließlich null, MUSS es den Weg zum 1. Juni des Folgejahres zeigen und DARF NICHT „keine Pflicht“ sagen. Ab 10 Tonnen, also auch bei genau 10 Tonnen, MUSS es jede festgehaltene Systemmeldung spiegeln, ohne eine Tageszahl für „unverzüglich“ zu erfinden. Ist die Vorjahresmasse unbekannt, MUSS der Zeitpunkt unklar bleiben und DARF NICHT als Kleinmengenweg gelten.

#### Scenario: Unter zehn Tonnen
- **WHEN** das Vorjahr 1,000 Tonne systembeteiligungspflichtiger Verpackung hat
- **THEN** zeigt das System den 1. Juni und keinen Satz, es bestehe keine Pflicht

#### Scenario: Genau zehn Tonnen
- **WHEN** das Vorjahr genau 10,000 Tonnen hat
- **THEN** zeigt das System den Spiegelweg und erfindet keine Frist in Tagen

### Requirement: Schwellen nur anzeigen
Das System MUSS (SHALL) die Schwellen der Vollständigkeitserklärung anzeigen: Glas weniger als 80 Tonnen, Papier weniger als 50 Tonnen, jede übrige Materialart weniger als 30 Tonnen. Bei genau 80, 50 oder 30 Tonnen MUSS es die Schwelle als erreicht zeigen. Eine erreichte Schwelle genügt. Es DARF NICHT testieren und NICHT einreichen. Den 15. Mai MUSS es als das Datum zeigen, das der Überblick nennt.

#### Scenario: Genau 80 Tonnen Glas
- **WHEN** die gespeicherte Glasmasse genau 80,000 Tonnen ist
- **THEN** zeigt das System die Schwelle als erreicht und bietet keine Erklärung zum Einreichen an

### Requirement: Portaleigene Tage, abgelaufene Übergänge nicht
Das System MUSS (SHALL) den 31. Dezember als letzten Tag zeigen, an dem das Portal eine initiale Planmenge für das Folgejahr annimmt, und den 1. Juni als letzten Tag der Jahresabschlussmeldung. Es DARF die am 28. Dezember 2026 schon abgelaufenen Übergangsfristen des § 68 Absatz 2 NICHT anzeigen.

#### Scenario: Planmenge im Januar
- **WHEN** am 2. Januar eine initiale Planmenge für das schon laufende Jahr erzeugt werden soll
- **THEN** weist das System auf den abgelaufenen 31. Dezember hin und schreibt keinen unterjährigen Typcode

### Requirement: Ordner, keine Erklärung
Das System MUSS (SHALL) Lieferantenblätter und die Dateien, die die Person schon hat, am Pack oder am Jahr halten. Hat die Person festgehalten, Erzeuger zu sein, MUSS es einen Platz für die technische Dokumentation und eine außerhalb der App unterschriebene Erklärung bieten. Es DARF diese Erklärung NICHT erzeugen und NICHT sagen, die Packung sei konform. Nachweise DÜRFEN NICHT nach einem kurzen selbst gesetzten Datum gelöscht werden.

#### Scenario: Erklärung erzeugen
- **WHEN** jemand eine Konformitätserklärung erzeugen will
- **THEN** bietet das System das nicht an und verweist auf den Ordner für eine mitgebrachte Datei
