# Agenten verbinden (MCP) · Connecting agents (MCP)

[Deutsch](#deutsch) · [English](#english) · [Für Entwickler:innen](#für-entwicklerinnen)

Jede App der Suite hat diesen MCP-Server (Entscheidung D16 in `docs/decisions.md`). Ein Produkt passt die Namen an (`BRAND` in `src/shared/brand.ts`) und schreibt seine Anleitung für Agenten (`agents.mcp.productGuide` in `src/server/lang/catalog/agents.ts`). In den Beispielen steht `openverpackung` für den Produktnamen.

## Deutsch

Die App hat einen MCP-Server unter `https://<deine-instanz>/mcp`. Ein KI-Assistent wie Claude arbeitet darüber mit Deinem Zugang: Er sieht und darf genau das, was Du siehst und darfst, auf Wunsch weniger. Jeder Aufruf steht unter **Einstellungen → Agenten**.

Was ein Agent kann: Packungen, Aufträge als JSON, Buchungen und offene Punkte lesen und anlegen, soweit Deine Rechte das hergeben. Entwürfe sind in der App als „Agent“ gekennzeichnet.

Was er nicht kann: eine Auftragsliste als Datei einlesen, eine Meldung bestätigen, den Systembogen oder die XML herunterladen, Zugänge, Rollen, API-Schlüssel oder Agenten-Tokens verwalten, die Auskunft nach Art. 15, den Gesamtexport oder den Inhalt gespeicherter Dateien holen. Bestätigen bleibt eine Person im Browser. Was ein Agent anlegt oder ändert, trägt Deinen Namen mit dem Zusatz „Agent: …“, auch im Änderungsprotokoll.

Die App lizenziert keine Verpackung, meldet niemanden an und macht keine Packung zulässig. Version 1 schreibt die unterjährige Datei nicht. `HMM1` ist im Schema gültig. Die Ablehnung nennt diese Grenze, nicht einen Schemafehler.

### Claude Code

```sh
claude mcp add --transport http openverpackung https://<deine-instanz>/mcp
```

Beim ersten Aufruf öffnet sich der Browser: Melde Dich an, wähle „Nur lesen“ oder „Lesen und ändern“ und die Gültigkeit, dann **Erlauben**. Bequemer geht es mit dem Plugin (`plugins/openverpackung/`, siehe README).

### Claude Desktop und claude.ai

Einstellungen → Konnektoren → **Eigenen Konnektor hinzufügen**. URL: `https://<deine-instanz>/mcp`. Danach **Verbinden**, anmelden, erlauben.

### Skripte und Programme ohne OAuth

Unter **Einstellungen → Agenten → Token für Skripte** erstellst Du ein Token (`ov_pat_…`). Es wird nur einmal angezeigt. Schick es als Kopfzeile `Authorization: Bearer <Token>` an `/mcp` oder an die API (`/api/v1`, Beschreibung unter `/api/docs`). Du kannst es auf „Nur lesen“ und auf bestimmte Bereiche beschränken.

### Trennen

**Einstellungen → Agenten → Trennen** beim jeweiligen Agenten. Das wirkt sofort: Der nächste Aufruf bekommt 401. Ein gesperrter Zugang nimmt alle seine Agenten mit.

### Öffentliche Demo

Eine öffentliche Demo gibt es noch nicht. Bis es eine gibt: keine echten Kundendaten, auch nicht in einem Testzugang, den sich mehrere Leute teilen.

## English

The app has an MCP server at `https://<your-instance>/mcp`. An AI assistant such as Claude works through it with your account: it sees and may do exactly what you see and may do, or less if you choose. Every call is listed under **Settings → Agents**.

What an agent can do: read and create packs, orders as JSON, bookings and open points, within your rights.

What it cannot do: upload an order file, confirm a report, download the sheet or the XML, manage accounts, roles, API keys or agent tokens, or fetch the Art. 15 access report, the full export or the content of stored files. Confirmation stays with a person in the browser. What an agent creates or changes carries your name with the note "Agent: …", in the audit log as well.

The app does not license packaging, does not register anyone and does not make a pack compliant. Version 1 does not write the intra-year file. `HMM1` is valid in the schema. The refusal names that limit, not a schema error.

### Claude Code

```sh
claude mcp add --transport http openverpackung https://<your-instance>/mcp
```

On first use your browser opens: sign in, choose "Read only" or "Read and change" and how long it is valid, then **Allow**. The plugin (`plugins/openverpackung/`, see the README) does this in one step.

### Claude Desktop and claude.ai

Settings → Connectors → **Add custom connector**. URL: `https://<your-instance>/mcp`. Then **Connect**, sign in, allow.

### Scripts and programs without OAuth

Under **Settings → Agents → Token for scripts** you create a token (`ov_pat_…`). It is shown only once. Send it as the header `Authorization: Bearer <token>` to `/mcp` or to the API (`/api/v1`, described at `/api/docs`). You can limit it to read only and to certain areas.

### Disconnecting

**Settings → Agents → Disconnect** next to the agent. It takes effect at once: the next call gets 401. A locked account takes all its agents with it.

### Public demo

There is no public demo yet. Until there is one, do not enter real customer data, including in an account that several people share.

## Für Entwickler:innen

- `src/server/agents/index.ts`: `registerAgentHooks` (vor dem Actor-Hook: Token auflösen, Rate-Limit, Aufrufprotokoll) und `registerAgentEndpoints` (MCP und OAuth); `app.ts` ruft beide.
- `src/server/agents/mcp.ts`: Werkzeuge aus dem OpenAPI-Dokument, eines je `operationId`; über 60 sichtbaren Operationen drei Meta-Werkzeuge (`search_operations`, `describe_operation`, `call_operation`). Jeder Aufruf läuft als interne Anfrage derselben Route mit dem Token, also mit Rechten, Validierung, Idempotenz und Audit.
- `src/server/agents/oauth.ts`: OAuth 2.1 (Metadaten, dynamische Registrierung, PKCE S256, Zustimmung unter `/app/verbinden`, Token nur für `/mcp`).
- `src/server/agents/tokens.ts`: persönliche Tokens `ov_pat_`, OAuth-Tokens `ov_oat_`, höchstens 10 aktive je Zugang, nur der Hash gespeichert, Aufrufe 90 Tage.
- Produktteil in `src/server/policy.ts`: `TAG_MODULES` und `AGENT_HIDDEN_PATHS`. Verborgen sind `/imports` und bei einer Meldung Bestätigen, Bogen und XML. Packungen, JSON-Aufträge, Buchungen und offene Punkte bleiben erreichbar.
- Tests: `tests/agents/`, E2E `e2e/81-agents.spec.ts`.
