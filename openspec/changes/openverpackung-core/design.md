# Design: openverpackung-core

## Context

OpenVerpackung ist ein Mengenbuch, kein duales System und kein Bevollmächtigter. Arbeitsname und Slug, nicht Tims Entscheidung. Deutschland nur ist eine Arbeitsannahme, nicht Tims Entscheidung. Die Rechtslage steht in `research/openverpackung/legal.md` (gelesen 28. Dezember 2026). Dieses Design setzt sie um und entscheidet sie nicht neu.

Das Chassis bleibt der Stack: Fastify, Zod, Kysely, PostgreSQL, React. Migrationen der App beginnen bei `1000`. Eine Chassis-Migration wird nicht angefasst. Aussehen gehört nicht in diese Änderung.

## Goals / Non-Goals

**Goals**

- Dieselbe gespeicherte Summe in Systembogen und LUCID-Datei, jedes Kilogramm mit Ursprung.
- Fehlendes Gewicht, unentschiedene Erstattung und eine abweichende eingetippte Menge bleiben draußen.
- XML wie Schema und Anleitung, ohne den unterjährigen Typcode.

**Non-Goals**

- Einreichen, Registrieren, Lizenzieren, Konformität erklären, Preis nennen, zweites Land, Live-Shop.

## Decisions

1. Buchungen speichern Milligramm und sind unveränderlich. Eine Korrektur ist eine neue Buchung.
2. Gerundet wird einmal je Material, System und Zeitraum, kaufmännisch, Hälfte weg von null, auf 0,001 kg (1000 mg). Beide Dateien lesen diese gespeicherte Summe.
3. Zwei Module: `packaging` und `reports`. Keine vierte Rolle. Zweiter Faktor bleibt empfohlen, nicht Pflicht (`MFA_MODULES` bleibt leer).
4. Die Ausgabe bestätigt eine Person im Browser. Agenten rufen diese Route nicht auf.
5. Keine Webhook-Themen für Mengen. `WEBHOOK_TOPICS` bleibt, wie es ist.
6. Kein gehosteter Preis und keine Farbe in diesem Design.

## 1. Schema

Eine Datei: `migrations/1000_packaging.sql`. Darin `create or replace function ov_seed_builtin_roles` und das Update bestehender Rollen mit abgeschaltetem Trigger `role_builtin_immutable`, wie `docs/BUILDING-A-PRODUCT.md` es beschreibt. Jede Tabelle hat `organization_id uuid not null references organization(id)`, `created_at`, `updated_at` und den Trigger `ov_bump_updated_at`. Keine Tabelle hat `person_id`. Deshalb kein Eintrag in `ART15_TABLES` (`src/server/routes/privacy.ts`) und kein Eintrag in `CHILDREN` (`src/server/exports/full.ts`).

Typen kommen nach `src/server/db.ts`.

### 1.1 Profil und System

`packaging_profile`, eine Zeile je Organisation:

- `producer_status` und `manufacturer_status`: `recorded_yes`, `recorded_no`, `unknown`
- `lucid_registration_number text` nullable, nur der eingetippte Text
- `previous_year_mass_mg bigint` nullable
- `service_pack_only boolean not null default false`
- `default_shipping_pack_id uuid` nullable

`packaging_system`:

- `operator_id text not null check (operator_id ~ '^[A-Z]{2}[0-9]{13}$')`
- `registration_number text` nullable
- `valid_from date not null`, `valid_to date`
- eindeutig je Organisation und `operator_id`

Stimmen Profil-Nummer und System-Nummer nicht überein, blockiert das den Export. Die App erfindet keine Nummer. `DE0000000000001` ist nur der Platzhalter des Rechenbeispiels, nie ein Formularvorschlag.

### 1.2 Packungen

`pack`: `name`, `kind` (`product` oder `shipping`), `sku`, `valid_from`.

`pack_component`: `pack_id`, `name`, `material_code`, `milligrams bigint`, `source` (`weighed`, `supplier_sheet` oder `none`), `valid_from`, `superseded_at`. Eine Zeile mit `source = none` oder `milligrams is null` kann nicht gebucht werden. Ein neues Gewicht ist eine neue Zeile, nicht ein Update der alten.

`pack_file`: `pack_id`, `file_id` auf die Chassis-Tabelle `file`. Die Datei bleibt `purpose = document`, `retention_class = voucher`, nicht `temporary`.

### 1.3 Aufträge

`shop_order`: `external_number`, `ordered_on date`, `destination_country text`, `financial_status`, `fulfillment_status`. Keine Namensspalten.

`order_line`: `order_id`, `sku`, `quantity int check (quantity > 0)`, `requires_shipping boolean`.

`shipment`: `order_id`, `shipped_on date` nullable, `pack_id` nullable, `counted boolean`. Eine gezählte deutsche Sendung hat genau eine Versandpackung, bis die Person eine andere Zahl festhält.

`order_import`: Dateiname, Hash, Zeilenzahl, `undone_at`. `import_row` hält nur die schon bereinigte Zeile und den Fehlertext, keine verworfene Namensspalte.

### 1.4 Buchungen und offene Punkte

`booking`:

- `year int`, `system_id uuid` nullable
- `material_code text not null`
- `milligrams bigint not null check (milligrams <> 0)`
- `source_kind` in `order_line`, `shipment`, `piece`, `credit`
- genau einer von `order_line_id`, `shipment_id` gesetzt, und immer `pack_component_id`
- `count int` nur bei `piece`
- Milligramm nach dem Insert nicht mehr änderbar (Trigger)

`open_point`: `kind` in `missing_weight`, `refund`, `foreign`, `mismatch`, `year_unclear`, `second_system`, `intra_year`, `code`, `blocks_export boolean`, `status` in `open`, `decided`, `reason text`.

`typed_quantity`: System, Jahr, Materialcode, `mass_text`. Weicht sie von der gespeicherten Summe ab, entsteht `mismatch` und beide Dateien bleiben zu.

### 1.5 Meldungen

`report`: `year`, `type_code` in `HPM1`, `HJM1`, `HNM1`, `HAM1`, `period_from`, `period_to`, `system_id`, `status` in `draft`, `exported`, `exported_at`, `confirmed_at`, `confirmed_by uuid`. Check: beide Daten im selben Kalenderjahr. Kein Wert `HMM1`.

`report_line`: `material_code`, `milligrams_raw`, `milligrams_rounded`, `mass_text`. Eindeutig je Meldung und Code.

`report_booking`: welche Buchungen in dieser Ausgabe stecken. Eine Buchung in einer ausgegebenen Meldung kann nicht gelöscht und ihr Import nicht zurückgenommen werden.

Die Bytes der XML und des Bogens liegen in `report_blob` (`bytea` oder Text), nicht in `file`, damit der Chassis-Ausschluss für Datei-Inhalte und der Art.-15-Export der Personendateien sie nicht mitnehmen. Der Abruf der Bytes ist eine eigene Route.

### 1.6 Regeln, die die Datenbank erzwingt

- `operator_id` nur im Schema-Muster.
- `type_code` ohne HMM1.
- Buchung ohne Bestandteil unmöglich.
- `milligrams` unveränderlich.
- Zeitraum nicht über den Jahreswechsel.
- `pack_component.source = none` kann nicht referenziert werden (Trigger).

Jahr und Code prüft die Anwendung zusätzlich, weil das XSD 60000 und 68000 gleichzeitig aufzählt:

| Jahr | erlaubt | verboten |
|---|---|---|
| 2019–2026 | 10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000 | 68000, 39000, 49000, 79000 |
| ab 2027 | 10000, 20000, 30000, 40000, 50000, 68000, 70000, 80000 | 60000, 39000, 49000, 79000 |

## 2. API

Präfix `/api/v1`. Jede Route hat `schema` mit `tags`, `summary` und Antwort, damit sie eine `operationId` über `operationIdOf` in `src/server/app.ts` bekommt. Fehler sind `Problem`. PATCH nutzt `If-Match`. Anlegende POST stehen in `IDEMPOTENT_ROUTES` (`src/server/http/idempotency.ts`) mit dem Modul `packaging` oder `reports`.

| Methode und Pfad | operationId | Modul | Lane |
|---|---|---|---|
| GET/PUT `/packaging/profile` | `getPackagingProfile`, `putPackagingProfile` | packaging | l1 |
| GET/POST `/packaging/systems` | `getPackagingSystems`, `postPackagingSystems` | packaging | l1 |
| PATCH `/packaging/systems/:id` | `patchPackagingSystemsId` | packaging | l1 |
| GET/POST `/packs` | `getPacks`, `postPacks` | packaging | l1 |
| GET/PATCH `/packs/:id` | `getPacksId`, `patchPacksId` | packaging | l1 |
| POST `/packs/:id/components` | `postPacksIdComponents` | packaging | l1 |
| GET/POST `/orders` | `getOrders`, `postOrders` | packaging | l2 |
| POST `/imports` | `postImports` | packaging | l2 |
| POST `/imports/:id/commit` | `postImportsIdCommit` | packaging | l2 |
| POST `/imports/:id/undo` | `postImportsIdUndo` | packaging | l2 |
| GET `/bookings` | `getBookings` | packaging | l3 |
| POST `/bookings` | `postBookings` | packaging | l3 |
| GET `/open-points` | `getOpenPoints` | packaging | l3 |
| POST `/open-points/:id/decide` | `postOpenPointsIdDecide` | packaging | l3 |
| GET/POST `/reports` | `getReports`, `postReports` | reports | l4 |
| POST `/reports/:id/confirm` | `postReportsIdConfirm` | reports | l4 |
| GET `/reports/:id/sheet` | `getReportsIdSheet` | reports | l4 |
| GET `/reports/:id/xml` | `getReportsIdXml` | reports | l4 |
| GET `/duties` | `getDuties` | packaging | l5 |
| PUT `/duties/previous-year` | `putDutiesPreviousYear` | packaging | l5 |
| POST `/packs/:id/files` | `postPacksIdFiles` | documents | l5 |

`Countable` in `src/server/limits.ts` wird um `pack` und `order` erweitert. Vor dem Insert ruft die Route `assertCanAdd` auf. Das ist der Haken für die gehostete Fassung, kein Preis.

`GET /overview/counts` in `src/server/routes/access.ts` liefert `openPoints` nur mit Leserecht auf `packaging`, sonst `null`.

Audit in derselben Transaktion, Aktionen: `profile.updated`, `system.recorded`, `pack.created`, `pack.weighed`, `order.imported`, `booking.added`, `open_point.decided`, `report.exported`. `AUDIT_MODULES`: diese Typen auf `packaging` oder `reports`. Kein Kundenname im Diff.

## 3. Invarianten

`src/server/verpackung/round.ts` und `sum.ts` gehören der Grundlage. Lanes rufen sie auf und schreiben sie nicht.

1. Summe der Milligramm je Material, dann einmal runden. `12500` mg wird `13000` mg, Text `0,013`. `−12500` mg wird `−0,013`.
2. Bogen und XML lesen `report_line.mass_text`. Sie rechnen nicht.
3. Eine Buchung ohne Auftrag, Sendung oder Bestandteil mit Quelle existiert nicht.
4. Leere Quelle, Erstattung ohne Entscheidung, Zielland nicht `DE`, Jahreskonflikt ohne Wahl und eine abweichende eingetippte Menge erzeugen keine Zeile in `report_line`.
5. Eine Stückrechnung ist ein Insert. Sie ändert keine Buchung mit `source_kind` aus einer Wägung.
6. Ein zweites System ohne Zuordnung jeder Buchung lässt `postReports` mit 409 `second-system` scheitern.
7. HNM1 ohne ausgegebene Vollmeldung desselben Zeitraums scheitert mit 409 `nothing-to-add`.
8. HMM1 ist im Schema gültig: das Muster `H[PMJNA]M1` enthält M. Die Anleitung und das Schema widersprechen sich hier nicht. Version 1 schreibt den Code trotzdem nicht, weil `product.md` die unterjährige Datei ausgenommen hat. Die API lehnt ihn ab und nennt den Grund, nicht einen Schemafehler.
9. Die App speichert kein Passwort und ruft kein Register auf.

Der Systembogen hat die Spalten Zeitraum von, Zeitraum bis, Systembetreiber-ID, Registrierungsnummer (nur zur Sichtprüfung, kein XML-Feld), Materialcode, Masse. Dieselbe `mass_text` wie die XML.

Die XML beginnt mit den Bytes `EF BB BF`, dann die Elemente in der Reihenfolge des XSD: `VersionNoInterface` `1.0`, `PackagingTypeCode` `V`, `TypeOfReportCode`, `ReportingPeriodFrom`, `ReportingPeriodTo`, `ListOfSystemOperators`. Zeichen außerhalb Latin-1, Latin-2 und Latin-3 lehnt der Schreiber ab.

## 4. Rechte

In `src/server/policy.ts` kommen `packaging` und `reports` zu `MODULES`. `MODULE_LABEL` in `src/shared/access.ts`: „Verpackung“ und „Meldungen“. `MFA_MODULES` bleibt `[]`. `requireStepUp` bleibt die Chassis-Funktion.

| Rolle | packaging | reports |
|---|---|---|
| admin | write | write |
| staff | write | write |
| reader | read | read |

`postReportsIdConfirm` ruft `requirePerson` und `requireStepUp` auf. Ein Token, auch ein persönliches Agenten-Token, erhält 403 `person-required`.

Lesezugriff darf Summen und Dateien lesen, nachdem eine andere Person sie ausgegeben hat, und darf sie nicht erzeugen.

## 5. DSGVO

Verantwortlich beim Selbsthosting ist der Betreiber der Instanz, nicht KI Katapult. Die App schickt keine Aufträge, Mengen oder Namen nach Hause.

Der Import in `src/server/verpackung/import/drop.ts` wirft Spalten weg, deren Name auf Name, E-Mail, Telefon oder Straße steht, bevor eine Zeile die Datenbank sieht. Die Mengenrechnung braucht diese Spalten nicht.

`anonymiseBlockers` in `src/server/gdpr/service.ts` bekommt keinen Verpackungsgrund, weil keine Tabelle auf `person` zeigt. Dateien im Ordner hängen am Pack, nicht an einer Person, und haben `retain_until`. Die Chassis-Löschung (`deletionBlocker` in `src/server/files/chain.ts`) lässt sie bis zu diesem Tag stehen.

Haltedauer, wenn die Person Erzeuger als `recorded_yes` festgehalten hat: zehn Jahre ab dem 31. Dezember des Buchungsjahres bei festgehaltener Wiederverwendung, sonst fünf. Ist die Art unklar, zehn. Das ist der längere Riegel der App, keine rechtliche Einordnung. Für die LUCID-Kopie nennt die gelesene Rechtsdatei keine eigene Frist. Dieselbe Haltedauer gilt, damit die App sie nicht nach einem kurzen eigenen Datum löscht.

Kein Analyse-Cookie, keine Schrift von einem fremden Server. Das ist schon Chassis-Regel und bleibt es.

## 6. MCP

Werkzeuge entstehen aus der OpenAPI-Datei (`src/server/agents/mcp.ts`). Die Produktgrenzen stehen in `AGENT_HIDDEN_PATHS` in `src/server/policy.ts`, zusätzlich zur Chassis-Liste `EXCLUDED`:

- `/imports` und `/imports/` (Roh-Upload)
- `/reports/` plus Bestätigung und Byte-Abruf (`confirm`, `sheet`, `xml`)

Agenten dürfen Packungen, Aufträge als JSON, Buchungen und offene Punkte mit den Rechten der Person. Ausgabe und Datei-Bytes nicht. `agents.mcp.productGuide` sagt: zuerst `getAuthMe`, nichts einreichen, die Person lädt selbst hoch, Bestätigung nur im Browser. Diesen Text schreibt die Integration, nicht eine Feature-Lane.

`TAG_MODULES`: die Tags `packaging` und `reports` heißen wie die Module. Ein extra Eintrag ist nicht nötig, solange die Tags dieselben Namen tragen.

## 7. Demo

`src/server/demo/seed.ts` legt die Daten über die öffentliche API an, wie das Chassis es für Aufgaben tut. Erfundene Firma, ein System mit einer offensichtlich unechten ID, die die Person in der Demo selbst einträgt, Packungen mit und ohne Quelle, ein erstatteter Auftrag, eine Auslandssendung. Kein Passwort, kein Satz „gemeldet“. Die öffentlichen Zugänge bleiben die zwei aus `src/server/demo/login.ts`; die Integration setzt die Adressen auf `admin@openverpackung.example` und `test@openverpackung.example`. Roh-Uploads sperrt `DEMO_LOCKED` in `src/server/app.ts` schon, weil der Typ `application/octet-stream` ist.

## 8. Lanes

L0 allein zuerst, l1 bis l5 parallel in eigenen Worktrees, L6 allein zuletzt. Keine Lane hat mehr als die hier genannten Dateien. Überlappung ist ein Fehler. Eine nötige Änderung außerhalb der eigenen Dateien geht nach `HANDOFF-<lane>.md`.

| Lane | Eigene Dateien, niemand sonst schreibt sie | Seiten unter /app |
|---|---|---|
| **l1 Packungen und Beteiligung** | `src/server/routes/verpackung/{profile,systems,packs}.ts`, `src/server/verpackung/operators.ts`, `src/shared/verpackung/packs.ts`, `src/web/pages/verpackung/packs/**`, `src/web/pages/verpackung/settings/**`, `src/web/lang/catalog/verpackung/packs.ts`, `src/server/lang/catalog/verpackung/packs.ts`, `tests/verpackung/packs/**`, `e2e/30-packs.spec.ts` | `/packungen`, `/packungen/:id`, `/einstellungen/verpackung` |
| **l2 Aufträge** | `src/server/routes/verpackung/{orders,imports}.ts`, `src/server/verpackung/import/**`, `src/shared/verpackung/orders.ts`, `src/web/pages/verpackung/orders/**`, `src/web/pages/verpackung/import/**`, `src/web/lang/catalog/verpackung/orders.ts`, `src/server/lang/catalog/verpackung/orders.ts`, `tests/verpackung/orders/**`, `e2e/31-orders.spec.ts` | `/auftraege`, `/einlesen` |
| **l3 Mengen** | `src/server/routes/verpackung/{bookings,openPoints}.ts`, `src/server/verpackung/openPoints.ts`, `src/shared/verpackung/ledger.ts`, `src/web/pages/verpackung/ledger/**`, `src/web/lang/catalog/verpackung/ledger.ts`, `src/server/lang/catalog/verpackung/ledger.ts`, `tests/verpackung/ledger/**`, `e2e/32-ledger.spec.ts` | `/mengen`, `/offen` |
| **l4 Dateien** | `src/server/routes/verpackung/reports.ts`, `src/server/verpackung/{xml,sheet}.ts`, `src/shared/verpackung/reports.ts`, `src/web/pages/verpackung/reports/**`, `src/web/lang/catalog/verpackung/reports.ts`, `src/server/lang/catalog/verpackung/reports.ts`, `tests/verpackung/reports/**`, `e2e/33-reports.spec.ts` | `/meldungen`, `/meldungen/:id` |
| **l5 Termine und Ordner** | `src/server/routes/verpackung/{duties,folder}.ts`, `src/server/verpackung/thresholds.ts`, `src/shared/verpackung/duties.ts`, `src/web/pages/verpackung/duties/**`, `src/web/pages/verpackung/folder/**`, `src/web/lang/catalog/verpackung/duties.ts`, `src/server/lang/catalog/verpackung/duties.ts`, `tests/verpackung/duties/**`, `e2e/34-duties.spec.ts` | `/termine`, `/ordner` |

**L0 Grundlage** besitzt während ihres Laufs alles andere, einschließlich der Chassis-Dateien, die sie anfassen muss: `migrations/1000_packaging.sql`, `src/server/db.ts`, `policy.ts`, `src/shared/access.ts`, `app.ts`, `limits.ts`, `src/server/http/idempotency.ts`, `src/server/routes/access.ts` (nur die Zähler), `src/server/verpackung/{round,sum,codes,book}.ts`, `src/shared/verpackung/common.ts`, `src/server/routes/verpackung/index.ts`, `src/web/App.tsx`, `src/web/lib/nav.ts`, `src/web/lib/waiting.ts`, `src/web/pages/Overview.tsx`, `src/server/lang/index.ts`, `src/web/lang/index.ts`, `package.json` (Name), Testdatenbanken `openverpackung_test` und `openverpackung_e2e`. Sie legt jede Datei der Tabelle als Stub an (Route 501 `not-built`, Seite mit Titel). Sie legt keine Farben an.

Signaturen, die L0 festschreibt und die Lanes nur aufrufen: `roundKg`, `storedSum`, `codeForYear`, `writeBooking`. l2 ruft `writeBooking` nach dem Commit auf. l3 entscheidet offene Punkte und ruft dieselbe Funktion. l4 liest nur `storedSum`.

**L6 Integration** besitzt `src/landing/**`, `plugins/**`, `.claude-plugin/**`, `src/server/demo/**`, `src/server/lang/catalog/agents.ts`, `src/shared/brand.ts` (nur Name, Kurzname, Satz; keine Farbe), `README.md`, `docs/agents.md`, `docs/anleitung.md`, `tests/verpackung/acceptance.test.ts`, `e2e/39-whole-job.spec.ts`, `e2e/{20-a11y,60-demo-start,80-landing}.spec.ts`. Sie wendet `HANDOFF-*.md` an und entfernt die Stubs.

Datenbanken: Slug mit Unterstrich, `openverpackung_test` und `openverpackung_e2e`, in `tests/helpers.ts` und `playwright.config.ts`. Das ist L0, weil die Chassis-Dateien heute `chassis_test` und `chassis_e2e` heißen.

## 9. Tests und Rechenbeispiel

Das amtliche Beispiel-XML trägt das Jahr 2019 und die Systemnummer `DE1111111111111`. Es wird nicht als Produktbeispiel übernommen. Die Zahlen unten sind erfunden. Quellen der Formate: XSD und Anleitung XML, Version 1.3 vom 12. August 2026, gelesen 28. Dezember 2026.

**Stand.** Eine Person hat das System `DE0000000000001` eingetragen, die Registrierungsnummer `BEISPIEL-NICHT-ECHT`, und gesagt, jede gezählte deutsche Sendung nutze `KARTON-S`. Vorjahr 1,000 Tonne, also unter 10 Tonnen: eine Jahresabschlussmeldung, fällig am 1. Juni 2028, nicht „keine Pflicht“. Meldejahr 2027. Die Becherquelle war leer und ist von einer Person als Wägung 12,500 g nachgetragen worden. Deshalb steht 68000 in der Datei. Vor dieser Nachtragung stünde der Becher in keinem der beiden Dateien.

**Aufträge**

| Nr. | Datum | Status | Land | Zeilen | In der Datei |
|---|---|---|---|---|---|
| #1001 | 2027-03-02 | paid | DE | GLAS-250 × 2, BECHER × 1 | ja, plus eine Versandpackung |
| #1002 | 2027-03-04 | paid | FR | GLAS-250 × 1 | nein, Ausland |
| #1003 | 2027-03-05 | paid | DE | GLAS-250 × 1 | ja, plus eine Versandpackung |
| #1004 | 2027-03-06 | refunded | DE | GLAS-250 × 1 | nein, Erstattung offen |

**Gewichte, eingefroren**

| Bestandteil | Code | Gramm | Milligramm | Quelle |
|---|---|---|---|---|
| Karton | 20000 | 180,000 | 180000 | weighed |
| Klebeband | 50000 | 3,000 | 3000 | weighed |
| Glas | 10000 | 210,000 | 210000 | supplier_sheet |
| Deckel | 50000 | 4,000 | 4000 | supplier_sheet |
| Becher | 68000 | 12,500 | 12500 | weighed |

**Rechnung von Hand**

1. Glas: 2 Gläser auf #1001 und 1 Glas auf #1003. 3 × 210000 mg = 630000 mg. 630000 mg = 0,630 kg, ohne Rest. Gespeicherte Summe `0,630`.
2. Papier: zwei Sendungen, #1001 und #1003. 2 × 180000 mg = 360000 mg = 0,360 kg, ohne Rest. Gespeicherte Summe `0,360`.
3. Kunststoff: Klebeband 2 × 3000 mg = 6000 mg, Deckel 3 × 4000 mg = 12000 mg, zusammen 18000 mg = 0,018 kg, ohne Rest. Gespeicherte Summe `0,018`.
4. Flüssigkeitskarton: ein Becher auf #1001, 12500 mg. 0,001 kg sind 1000 mg. 12500 liegt genau zwischen 12000 und 13000. Hälfte weg von null ergibt 13000 mg = 0,013 kg. Gespeicherte Summe `0,013`. Die Buchung behält 12500 mg und zeigt auf #1001 und den Bestandteil Becher.

Beide Dateien enthalten nur diese vier Summen. Materialreihenfolge darf abweichen. Eine Nullzeile fehlt. Kein 60000. Kein HMM1. Keine Registrierungsnummer im XML. Der Bogen wiederholt `BEISPIEL-NICHT-ECHT` neben der System-ID, damit die Person sie mit dem Vertrag vergleichen kann.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Root>
  <VersionNoInterface>1.0</VersionNoInterface>
  <PackagingTypeCode>V</PackagingTypeCode>
  <TypeOfReportCode>HJM1</TypeOfReportCode>
  <ReportingPeriodFrom>2027-01-01</ReportingPeriodFrom>
  <ReportingPeriodTo>2027-12-31</ReportingPeriodTo>
  <ListOfSystemOperators>
    <SystemOperator>
      <SystemOperatorID>DE0000000000001</SystemOperatorID>
      <ListOfMaterials>
        <Material><MaterialCode>10000</MaterialCode><Mass>0,630</Mass></Material>
        <Material><MaterialCode>20000</MaterialCode><Mass>0,360</Mass></Material>
        <Material><MaterialCode>50000</MaterialCode><Mass>0,018</Mass></Material>
        <Material><MaterialCode>68000</MaterialCode><Mass>0,013</Mass></Material>
      </ListOfMaterials>
    </SystemOperator>
  </ListOfSystemOperators>
</Root>
```

Die Testdatei beginnt mit dem UTF-8-BOM. Der Vergleich gilt den geparsten Werten, nicht der Zeilenlänge.

**Weitere Fälle, nicht dieses Beispiel**

- Dieselbe Lage, bevor der Becher gewogen ist: drei Summen 0,630, 0,360, 0,018, kein 68000, Becher als offener Punkt.
- Eingetippte 0,020 kg Kunststoff bei gespeicherten 0,018 kg: Differenz 0,002 kg, keine Datei.
- Zehn weitere Deckel als Stückrechnung: neue Buchung 40000 mg, die Wägung des Bands bleibt. Neue Rohsumme Kunststoff 58000 mg = 0,058 kg.
- Code 60000 im Jahr 2027 wird abgelehnt.

`tests/verpackung/acceptance.test.ts` fährt das Beispiel über die API. `e2e/39-whole-job.spec.ts` fährt es im Browser. `tests/verpackung/foundation.test.ts` prüft die Rundung, die Codesperre und dass eine Chassis-Migration nicht in `1000` liegt.

## Offene Punkte

- Name, Slug und „nur Deutschland“ entscheidet Tim.
- Ob der Erzeuger-Ordner in Version 1 bleibt oder das Kilogramm-Versprechen allein ausliefert, entscheidet Tim. Dieses Design behält den Ordner, weil `product.md` ihn unter Must führt, und erzeugt keine Erklärung.
- Die unterjährige Meldung ist keine Schema-Lücke. `HMM1` passt auf `H[PMJNA]M1`, geprüft am 29. Dezember 2026 am gespeicherten XSD. Version 1 schreibt sie nicht, weil `product.md` sie ausgenommen hat. Tim kann sie nachziehen, ohne das Schema zu raten. Kein Probe-Upload.
- Ob Bestell- oder Versanddatum das Jahr bestimmt, wenn sie auseinanderfallen, ist offen. Die App fragt.
- Die Rundung „Hälfte weg von null“ steht nicht in der Anleitung. Sie ist die Produktregel, damit 12500 mg nicht einmal 0,012 und einmal 0,013 werden. Tim kann sie ändern, dann ändert sich das Beispiel.
- Die Systemnummern der Anleitung vom 12. August 2026 sind keine geschlossene Liste. Vor dem Einbau die PDF erneut lesen.
- Speicherort und Unterauftragsverarbeiter der gehosteten Fassung stehen nicht fest. Ohne sie kein Auftragsverarbeitungsvertrag. Kein Preis, bis Tim die Softwarepreise selbst gelesen hat.
- Eine gesetzliche Aufbewahrung nur für die Kopie der LUCID-Meldung steht in den gelesenen Paragraphen nicht. Die Haltedauer oben ist die der App.
