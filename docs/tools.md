# Werkzeuge des MCP-Servers · Tools of the MCP server

97 Operationen kann ein KI-Assistent höchstens aufrufen, jede mit den Rechten der Person, die ihn verbunden hat. Einlesen und das Bestätigen einer Ausgabe fehlen hier, weil der Server sie vor dem Assistenten verbirgt. Was eine Person frisch bestätigen muss, lehnt der Server trotzdem ab. Ein- und Ausgaben: `/api/docs` jeder Installation. Einrichten: [agents.md](agents.md).

An AI assistant can call at most these 97 operations, each with the rights of the person who connected it. Import and confirming an export are hidden from the assistant. Actions a person must confirm afresh are still refused. The descriptions are in German, as the server sends them. Setup: [agents.md](agents.md#english).

Erzeugt mit `npm run docs`, nicht von Hand ändern. Generated, do not edit.

## auth

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getAuthMe` | Das angemeldete Konto mit seinen effektiven Rechten (GET /auth/me) |  |
| `getSettingsOidc` | Einstellungen der Anmeldung über das Organisations-Konto (ohne Geheimnis) (GET /settings/oidc) |  |
| `putSettingsOidc` | Anmeldung über das Organisations-Konto einrichten (Issuer, Client-ID, Client-Secret) (PUT /settings/oidc) | ja · yes |

## organization

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getOrganization` | Stammdaten der Organisation (ETag für If-Match); braucht settings:read (GET /organization) |  |
| `patchOrganization` | Stammdaten der Organisation ändern (PATCH /organization) | ja · yes |

## persons

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getPersons` | Personen suchen und auflisten (Name, E-Mail, Ort) (GET /persons) |  |
| `postPersons` | Person anlegen (POST /persons) | ja · yes |
| `getPersonsId` | Eine Person (ETag für If-Match) (GET /persons/{id}) |  |
| `patchPersonsId` | Person ändern (mit If-Match) (PATCH /persons/{id}) | ja · yes |
| `postPersonsIdArchive` | Person archivieren (bleibt erhalten, erscheint nicht mehr in Listen) (POST /persons/{id}/archive) | ja · yes |
| `postPersonsIdUnarchive` | Person aus dem Archiv zurückholen (POST /persons/{id}/unarchive) | ja · yes |
| `postLetters` | Brief an eine oder mehrere Personen als PDF (DIN 5008, nach PLZ sortiert, für den Duplexdruck) (POST /letters) | ja · yes |
| `getCustomFields` | Eigene Felder (sensible nur mit Schreibrecht auf Personen) (GET /custom-fields) |  |
| `postCustomFields` | Eigenes Feld anlegen (POST /custom-fields) | ja · yes |
| `patchCustomFieldsId` | Eigenes Feld ändern (der Typ ist fest, sobald Werte existieren) (PATCH /custom-fields/{id}) | ja · yes |
| `deleteCustomFieldsId` | Eigenes Feld löschen; mit Werten nur, wenn der Name zur Bestätigung eingegeben wird (DELETE /custom-fields/{id}) | ja · yes |
| `getPersonViews` | Gespeicherte Ansichten der Personenliste (eigene und mit Deiner Rolle geteilte) (GET /person-views) |  |
| `postPersonViews` | Ansicht speichern (privat oder für eine Rolle) (POST /person-views) | ja · yes |
| `deletePersonViewsId` | Ansicht löschen (eigene, oder geteilte mit Einstellungsrechten) (DELETE /person-views/{id}) | ja · yes |

## access

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getRoles` | Rollen (eingebaute und eigene) (GET /roles) |  |
| `postRoles` | Eigene Rolle anlegen (z. B. als Kopie einer eingebauten) (POST /roles) | ja · yes |
| `patchRolesId` | Eigene Rolle ändern: Name, Rechte, ausgeblendete Felder (PATCH /roles/{id}) | ja · yes |
| `deleteRolesId` | Eigene Rolle löschen (nur solange sie niemandem zugewiesen ist) (DELETE /roles/{id}) | ja · yes |
| `getUsers` | Zugänge zur Verwaltung (GET /users) |  |
| `postUsers` | Zugang anlegen und Einladungslink erzeugen (Link wird nur einmal angezeigt) (POST /users) | ja · yes |
| `postUsersIdInvite` | Neuen Einladungslink erzeugen (der alte wird ungültig) (POST /users/{id}/invite) | ja · yes |
| `postUsersIdTotpReset` | Zweiten Faktor eines Zugangs zurücksetzen (Authenticator-App, Passkeys, Wiederherstellungscodes); beendet seine Anmeldungen (POST /users/{id}/totp/reset) | ja · yes |
| `patchUsersId` | Zugang ändern: Name, sperren/entsperren, Rollen (PATCH /users/{id}) | ja · yes |
| `getUsersIdPermissions` | Effektive Rechte eines Zugangs prüfen (GET /users/{id}/permissions) |  |
| `getApiTokens` | API-Schlüssel (GET /api-tokens) |  |
| `postApiTokens` | API-Schlüssel mit einer Rolle erstellen (wird nur einmal angezeigt) (POST /api-tokens) | ja · yes |
| `postApiTokensIdRevoke` | API-Schlüssel widerrufen (POST /api-tokens/{id}/revoke) | ja · yes |
| `getAuditEvents` | Änderungsprotokoll (neueste zuerst) (GET /audit-events) |  |

## system

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getOverviewCounts` | Wartende Arbeit für Übersicht und Navigation; null, wo der Zugang das Modul nicht lesen darf (GET /overview/counts) |  |
| `getJobs` | Eigene Hintergrundaufgaben: laufende und die der letzten 24 Stunden (GET /jobs) |  |
| `getJobsId` | Eine Hintergrundaufgabe (GET /jobs/{id}) |  |
| `getWebhooks` | Webhooks mit Zustellstatistik (GET /webhooks) |  |
| `postWebhooks` | Webhook anlegen; das Signatur-Geheimnis wird nur jetzt angezeigt. Nutzlast: id, event, entityType, entityId, occurredAt (Details über die API); Kopfzeilen X-OpenApp-Signature (sha256=HMAC des Zeitstempels, Punkt und Body), X-OpenApp-Timestamp (POST /webhooks) | ja · yes |
| `patchWebhooksId` | Webhook ein- oder ausschalten, Themen ändern (PATCH /webhooks/{id}) | ja · yes |
| `deleteWebhooksId` | Webhook löschen (mit seinen Zustellungen) (DELETE /webhooks/{id}) | ja · yes |
| `getWebhooksIdDeliveries` | Letzte 50 Zustellungen eines Webhooks (GET /webhooks/{id}/deliveries) |  |
| `postWebhooksIdTest` | Testereignis „webhook.test“ in die Warteschlange stellen (POST /webhooks/{id}/test) | ja · yes |

## communication

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `postMessagesRecipients` | Empfänger:innen ermitteln (mit Ausschlüssen und Gründen) (POST /messages/recipients) | ja · yes |
| `postMessagesPreview` | Betreff und Text für eine Person einsetzen (POST /messages/preview) | ja · yes |
| `postMessages` | E-Mail an die Empfänger:innen senden (über die Warteschlange) (POST /messages) | ja · yes |
| `getMessages` | Versendete E-Mails (GET /messages) |  |
| `getMailTemplates` | Vorlagen: eigene und System-Texte (Einladung, Passwort zurücksetzen) (GET /mail-templates) |  |
| `postMailTemplates` | Eigene Vorlage anlegen (POST /mail-templates) | ja · yes |
| `putMailTemplatesId` | Vorlage oder System-Text ändern (PUT /mail-templates/{id}) | ja · yes |
| `deleteMailTemplatesId` | Vorlage löschen; bei System-Texten gilt danach wieder der Standardtext (DELETE /mail-templates/{id}) | ja · yes |
| `postDeliveriesIdBounce` | Zustellung von Hand als unzustellbar markieren (sperrt die Adresse) (POST /deliveries/{id}/bounce) | ja · yes |
| `postMailUnblock` | Gesperrte Adresse wieder freigeben (z. B. nachdem das Postfach korrigiert ist); Abmeldungen bleiben bestehen (POST /mail/unblock) | ja · yes |
| `getMessagesStatus` | Ob der Versand gerade pausiert ist (und warum) (GET /messages/status) |  |
| `getMessagesId` | Nachricht mit Zustellprotokoll (GET /messages/{id}) |  |
| `getPersonsIdDeliveries` | E-Mails an eine Person (GET /persons/{id}/deliveries) |  |
| `postMailTest` | Test-E-Mail an Dich selbst schicken (prüft die SMTP-Einstellungen, mit SPF- und DMARC-Hinweisen) (POST /mail/test) | ja · yes |
| `postMailResume` | Angehaltenen Versand fortsetzen (nachdem die SMTP-Einstellungen stimmen) (POST /mail/resume) | ja · yes |

## documents

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getFolders` | Alle Ordner (GET /folders) |  |
| `postFolders` | Ordner anlegen (POST /folders) | ja · yes |
| `patchFoldersId` | Ordner umbenennen oder verschieben (PATCH /folders/{id}) | ja · yes |
| `deleteFoldersId` | Leeren Ordner löschen (DELETE /folders/{id}) | ja · yes |
| `patchFilesId` | Datei umbenennen, verschieben, Aufbewahrung oder Sperre ändern (gilt für alle Fassungen) (PATCH /files/{id}) | ja · yes |
| `deleteFilesId` | Datei mit allen Fassungen löschen (nicht bei Sperre oder laufender Aufbewahrungsfrist) (DELETE /files/{id}) | ja · yes |
| `getFolder` | Ordner: Dateien an Packungen, ohne erzeugte Erklärung (GET /folder) |  |
| `postPacksIdFiles` | Nachweis an eine Packung hängen. Die App erzeugt keine Konformitätserklärung. (POST /packs/{id}/files) | ja · yes |

## privacy

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getPersonsIdPrivacy` | Datenschutz einer Person: Einwilligungen, Löschsperre, was eine Anonymisierung verhindert (GET /persons/{id}/privacy) |  |
| `postPersonsIdConsents` | Einwilligung erfassen (ersetzt keine laufende für denselben Zweck) (POST /persons/{id}/consents) | ja · yes |
| `postConsentsIdWithdraw` | Einwilligung widerrufen (Zeitpunkt und Weg werden gespeichert) (POST /consents/{id}/withdraw) | ja · yes |
| `putPersonsIdLegalHold` | Löschsperre setzen oder aufheben (blockiert Anonymisierung) (PUT /persons/{id}/legal-hold) | ja · yes |
| `postPersonsIdAnonymise` | Person anonymisieren (endgültig; Belege in Aufbewahrung und gesperrte Dateien bleiben) (POST /persons/{id}/anonymise) | ja · yes |
| `getPrivacyReview` | Archivierte Personen, deren letzte Änderung länger als die Löschfrist zurückliegt (zur Prüfung, nichts wird ohne Klick gelöscht) (GET /privacy/review) |  |
| `putPrivacySettings` | Löschfrist nach der Archivierung (Monate) (PUT /privacy/settings) | ja · yes |

## tasks

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getTasks` | Aufgaben: offen (Standard), meine oder erledigt (GET /tasks) |  |
| `postTasks` | Aufgabe anlegen (die zugewiesene Person bekommt eine E-Mail) (POST /tasks) | ja · yes |
| `getTasksAssignees` | Wem eine Aufgabe gegeben werden kann (aktive Zugänge) (GET /tasks/assignees) |  |
| `patchTasksId` | Aufgabe ändern, zuweisen oder erledigen (PATCH /tasks/{id}) | ja · yes |
| `deleteTasksId` | Aufgabe löschen (Person, die sie angelegt hat, oder Verwaltung) (DELETE /tasks/{id}) | ja · yes |

## packaging

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getPackagingProfile` | Verpackungsprofil lesen (GET /packaging/profile) |  |
| `putPackagingProfile` | Verpackungsprofil speichern (PUT /packaging/profile) | ja · yes |
| `getPackagingSystems` | Systeme lesen (GET /packaging/systems) |  |
| `postPackagingSystems` | System eintragen (POST /packaging/systems) | ja · yes |
| `patchPackagingSystemsId` | System ändern (PATCH /packaging/systems/{id}) | ja · yes |
| `getPacks` | Packungen lesen (GET /packs) |  |
| `postPacks` | Packung anlegen (POST /packs) | ja · yes |
| `getPacksId` | Packung lesen (GET /packs/{id}) |  |
| `patchPacksId` | Packung ändern (PATCH /packs/{id}) | ja · yes |
| `postPacksIdComponents` | Bestandteil anlegen (POST /packs/{id}/components) | ja · yes |
| `getOrders` | Aufträge lesen (GET /orders) |  |
| `postOrders` | Auftrag anlegen (POST /orders) | ja · yes |
| `getBookings` | Gespeicherte Summe je Material lesen (GET /bookings) |  |
| `postBookings` | Stückrechnung hinzufügen oder Vertragsmenge eintragen (POST /bookings) | ja · yes |
| `getOpenPoints` | Offene Punkte lesen (GET /open-points) |  |
| `postOpenPointsIdDecide` | Offenen Punkt mit Grund entscheiden (POST /open-points/{id}/decide) | ja · yes |
| `getDuties` | Termine lesen: Meldeweg, Schwellen, Portaltage. Keine Einreichung. (GET /duties) |  |
| `putDutiesPreviousYear` | Vorjahresmasse speichern. Unbekannt bleibt leer und ist nicht der Weg unter 10 Tonnen. (PUT /duties/previous-year) | ja · yes |

## reports

| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |
|---|---|---|
| `getReports` | Meldungen lesen (GET /reports) |  |
| `postReports` | Meldung als Entwurf anlegen. Die Dateien entstehen erst nach Bestätigung im Browser. (POST /reports) | ja · yes |
