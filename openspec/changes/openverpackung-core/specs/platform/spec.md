## MODIFIED Requirements

### Requirement: Gruppierte Navigation mit Zahlen offener Arbeit
Das System MUSS (SHALL) in der Leiste Übersicht zeigen, dann die Gruppe „Mengen“ (Packungen, Aufträge, offene Punkte, Meldungen, Termine) und Einstellungen am Fuß. Einträge mit offener Arbeit MÜSSEN die Zahl am rechten Rand zeigen. Die Zahlen MÜSSEN aus `GET /api/v1/overview/counts` kommen, der für Module ohne Leserecht `null` liefert. Personen, Kommunikation und Dokumente bleiben erreichbar, die Dokumente über den Ordner der Nachweise und die Einstellungen.

#### Scenario: Zahlen folgen den Rechten
- **WHEN** ein Zugang ohne Recht auf Meldungen die Zahlen lädt
- **THEN** sind die Meldungs-Zahlen `null`, und der Eintrag Meldungen fehlt in der Leiste

### Requirement: Untere Leiste auf Telefonen
Das System MUSS (SHALL) unter 861 px statt der Seitenleiste eine untere Leiste mit Übersicht, offenen Punkten und Mehr zeigen; Mehr öffnet ein Panel mit allen übrigen Einträgen, sodass jede Route der Leiste erreichbar bleibt.

#### Scenario: Meldungen auf dem Telefon
- **WHEN** eine Person auf einem 390 px breiten Bildschirm „Mehr“ tippt
- **THEN** listet ein Panel unter anderem Packungen, Aufträge, Meldungen, Termine und Einstellungen

### Requirement: Übersicht als Liste offener Arbeit
Das System MUSS (SHALL) die Übersicht mit „Jetzt dran“ beginnen: offene Punkte des Mengenbuchs, eine fällige Datei ohne erfundene Tagesfrist, und die verbleibenden Einrichtungsschritte. Wartet nichts, MUSS die Liste das sagen. Ein abgeschlossener Export DARF NICHT als „fertig mit dem Gesetz“ erscheinen.

#### Scenario: Offenes Gewicht
- **WHEN** ein Bestandteil ohne Quelle im Jahr liegt
- **THEN** zeigt „Jetzt dran“ den offenen Punkt und einen Link zur Liste

### Requirement: Demo-Modus
Das System MUSS (SHALL) mit `DEMO_MODE=true` eine Demo-Organisation mit erfundenen Personen, Aufgaben, Dokumenten, Packungen, Aufträgen und offenen Punkten bereitstellen (`npm run seed:demo`), das Laden in eine Instanz mit echten Daten verweigern, auf jeder Seite ein Banner zeigen, das alle Daten als Demodaten kennzeichnet, abgemeldeten Besucher:innen den Demo-Zugang anbieten und die Demo alle `DEMO_RESET_HOURS` Stunden auf den Ausgangszustand zurücksetzen. Die Demomengen DÜRFEN NICHT als echte Meldung bezeichnet werden.

#### Scenario: Demo bei echten Daten verweigert
- **WHEN** eine Betreiber:in den Demo-Seed auf einer Instanz mit echten Daten ausführt
- **THEN** bricht der Befehl ab, ohne Daten zu ändern

#### Scenario: Demo-Zugang
- **WHEN** eine abgemeldete Besucher:in eine Demo-Instanz öffnet
- **THEN** sieht sie den Demo-Zugang und den Hinweis, dass die Demo regelmäßig zurückgesetzt wird

#### Scenario: Zurücksetzen der öffentlichen Demo
- **WHEN** das geplante Zurücksetzen läuft
- **THEN** werden alle Änderungen der Besucher:innen verworfen, und Anfragen warten mit 503, bis der Ausgangszustand wiederhergestellt ist
