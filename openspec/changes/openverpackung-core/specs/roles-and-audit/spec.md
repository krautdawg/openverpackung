## MODIFIED Requirements

### Requirement: Modulberechtigungen und eingebaute Rollen
Das System MUSS (SHALL) je Modul `none`, `read` oder `write` vergeben (Verpackung, Meldungen, Personen, Kommunikation, Dokumente, Einstellungen, Audit, Exporte, API) und die eingebauten Rollen Admin, Mitarbeit und Lesezugriff mitliefern, die nicht bearbeitet, nur kopiert werden können; es gibt keine Platzbegrenzung. Admin und Mitarbeit MÜSSEN Verpackung und Meldungen schreiben dürfen. Lesezugriff MUSS beides lesen dürfen und DARF NICHT schreiben.

#### Scenario: Eingebaute Rolle unveränderlich
- **WHEN** ein Admin die eingebaute Rolle Mitarbeit bearbeitet
- **THEN** lehnt das System ab und bietet an, sie in eine eigene Rolle zu kopieren

#### Scenario: Lesezugriff gibt keine Datei aus
- **WHEN** eine Person mit Lesezugriff eine Meldung ausgeben will
- **THEN** lehnt das System mit 403 ab
