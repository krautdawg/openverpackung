# OpenVerpackung

Mengenrechnung für einen kleinen Versand in Deutschland: Packungen wiegen, Aufträge einlesen, eine Summe je Material lesen, Systembogen und XML ausgeben. Die XML lädst Du selbst hoch. [English summary](#english)

**[Anleitung](docs/anleitung.md)** · **[User guide](docs/guide.md)** · **[Betrieb](docs/operations.md)** · **[Mitmachen, Fehler melden](CONTRIBUTING.md)**

> OpenVerpackung ist ein Arbeitsname und noch nicht veröffentlicht.

## Was die App macht

- **Packung wiegen.** Produkt- und Versandpackung, Bestandteil, Materialcode des Jahres, Gewicht aus der Waage oder vom Lieferantenblatt. Ein neues Gewicht ist eine neue Zeile.
- **Aufträge einlesen.** Tabelle mit Vorschau. Namen, E-Mail, Telefon und Straße werden vor dem Speichern verworfen. Eine deutsche Sendung mit Versandpackung zählt. Erstattung und Ausland werden offene Punkte, keine Buchung.
- **Eine Summe.** Milligramm je Material, dann einmal runden. Systembogen und XML zeigen denselben Text, drei Stellen, Komma.
- **Ausgabe im Browser.** Eine Person bestätigt die Meldung. Der Assistent kann das nicht. Die Datei geht nicht von allein irgendwohin.

Nicht dabei: eine Lizenz für Verpackungen, eine Anmeldung bei LUCID, eine Aussage, dass eine Packung damit zulässig ist. Die App speichert kein Passwort für ein Register und ruft keins auf. Version 1 schreibt die unterjährige Datei nicht. Der Code ist im Schema gültig. Die App lehnt ihn als Grenze dieser Version ab, nicht als Fehler des Schemas.

> OpenVerpackung rechnet mit dem, was Du einträgst. Es lizenziert keine Verpackung, meldet niemanden an und macht keine Packung zulässig.

## KI-Assistenten (MCP-Server)

Unter `/mcp` liegt ein MCP-Server. Ein Assistent liest und schreibt mit den Rechten der Person, die ihn verbunden hat. Bestätigen einer Meldung bleibt im Browser. Was der Assistent liest, geht an seinen Anbieter. Anleitung: [docs/agents.md](docs/agents.md)

```sh
claude mcp add --transport http openverpackung https://<deine-instanz>/mcp
```

Für Claude Code gibt es ein Plugin: [plugins/openverpackung/README.md](plugins/openverpackung/README.md).

## Selbst betreiben

Die geplante Adresse ist https://github.com/krautdawg/openverpackung. Das Repository ist noch nicht angelegt, und es gibt keinen gehosteten Preis.

```sh
git clone https://github.com/krautdawg/openverpackung && cd openverpackung
install -m 600 /dev/null deploy/.env
# in deploy/.env eintragen: DOMAIN, POSTGRES_PASSWORD, DATA_KEY (openssl rand -base64 32), SMTP_URL, MAIL_FROM
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
# https://<DOMAIN>/app/ öffnen und die Organisation anlegen
```

Bewahre `DATA_KEY` getrennt von der Datensicherung auf. Betrieb und Sicherung: [docs/operations.md](docs/operations.md).

## Lokal starten

Node 24 führt TypeScript direkt aus, Fastify 5 + zod, Kysely + pg auf PostgreSQL 18, React 19 + Vite, CSS mit Tokens, vitest, Playwright, ein Docker-Image.

```sh
cp .env.example .env              # Werte prüfen; Geheimnisse nie committen
npm ci
npm run dev                       # startet Postgres und Mailpit (docker compose), migriert, API + Vite
```

App: http://localhost:5173/app/. Landingpage: http://localhost:3400/ (nach `npm run build`). API-Doku: http://localhost:3400/api/docs. Demo-Daten: `DEMO_MODE=true npm run seed:demo` (nur in eine leere Datenbank, Zugänge stehen auf der Anmeldeseite).

## Prüfen

```sh
npm run typecheck
npm run lint
npm test                          # vitest, braucht Postgres (TEST_DATABASE_URL) und Mailpit
npm run test:e2e                  # Playwright, baut und startet die App auf 3401
npm run build && docker build -t openverpackung .
npx @fission-ai/openspec validate --all --strict
```

Starte immer nur eine Testsuite auf einmal. Regeln im Code: [AGENTS.md](AGENTS.md). Fachlicher Entwurf: `openspec/changes/openverpackung-core/`.

## English

OpenVerpackung is an open-source web app for a small seller in Germany who has to report packaging quantities. You weigh a pack, import orders, read one rounded sum per material, and export the same figure as a sheet and as XML. You upload the XML yourself. The app does not license packaging, does not register anyone, and does not make a pack compliant. Version 1 does not write the intra-year file. That code is valid in the schema. The app refuses it as a limit of this version, not as a schema error. OpenVerpackung is a working name. Nothing has been published yet, and there is no hosted price. [User guide](docs/guide.md) · [Connecting agents](docs/agents.md#english)

## Lizenz

[AGPL-3.0-only](LICENSE), Herkunft und Schriften in [NOTICE](NOTICE). Aufgebaut auf dem OpenApps-Chassis, abgeleitet aus [OpenVerein](https://github.com/KI-Klub-Werder-e-V/openverein) (`a90c228`, `MODULES.md`).
