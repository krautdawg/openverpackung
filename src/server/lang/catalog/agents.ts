/**
 * Server texts of the MCP server, the OAuth pages and the problems of the agent routes (docs/agents.md). Same shape as
 * core.ts. Every key is product-neutral except `agents.mcp.productGuide`: the one text a product writes for its own
 * agents (its main operations and the rules of its domain).
 */
const de = {
  'agents.oauth.errorTitle': 'Verbindung nicht möglich',
  'agents.oauth.errorAgain': 'Starte die Verbindung bitte noch einmal in Deinem KI-Client.',
  'agents.mcp.guideTitle': 'Anleitung für Agenten',
  'agents.mcp.guide': `Du handelst im Namen genau einer Person: der, die Dich verbunden hat. Du siehst und darfst, was sie sieht und darf, nicht mehr.

- Frag zuerst \`getAuthMe\`: wer bin ich, welche Rechte, welche Organisation.
- Ändere nichts ohne ausdrückliche Zustimmung Deiner Person. Aktionen, die eine frische Bestätigung verlangen, gehen nur im Browser.
- Fehler kommen als RFC 9457 (\`title\`, \`detail\`, bei Eingabefehlern \`errors\`). Bei 429 warte so viele Sekunden, wie \`retry-after\` sagt.
- Daten sind ISO 8601. Ändern (PATCH) braucht \`ifMatch\` mit der Version aus der letzten Antwort.
- Bei schreibenden POST-Aufrufen setz \`idempotencyKey\` und nimm bei einem erneuten Versuch denselben.
- Jeder Aufruf steht im Protokoll der Person unter Einstellungen → Agenten; sie kann Dich dort jederzeit trennen.`,
  'agents.mcp.productGuide': `## Packungen, Aufträge, Mengen

- Packungen und Bestandteile: \`getPacks\`, \`postPacks\`, \`postPacksIdComponents\`.
- Aufträge: \`getOrders\`, \`postOrders\`. Ein Auftrag mit leerer Quelle oder ohne Gewicht bleibt ein offener Punkt. Er wird nicht still auf null gesetzt.
- Jahrbuch: \`getBookings\`. Eine neue Wägung ist eine neue Zeile. Das gebuchte Gewicht bleibt stehen.
- Meldungen anlegen: \`postReports\`. Bestätigen und die Dateien holen geht nur im Browser. Die App lädt nichts zu LUCID oder zu einem System hoch.
- Die App lizenziert nicht, registriert nicht und erklärt keine Verpackung für konform.
- Personen lesen: \`getPersons\`.
- Was Du anlegst oder änderst, steht im Protokoll mit dem Namen Deiner Person und dem Zusatz „Agent: …“.`,
  'agents.mcp.searchTool': 'Findet Operationen der {product}-API, die dieses Token aufrufen darf (Stichwort oder Pfad, z. B. „persons“, „tasks“, „files“). Ohne Stichwort: alle.',
  'agents.mcp.searchQuery': 'Stichwort, leer für alle',
  'agents.mcp.describeTool': 'Zeigt Beschreibung und Eingabe-Schema einer Operation (Name aus search_operations).',
  'agents.mcp.callTool': 'Ruft eine Operation mit Deinen Rechten auf. Eingabe unter "input" wie in describe_operation: Pfad- und Query-Parameter als Felder, JSON-Body unter "body", bei PATCH "ifMatch". Ändere nichts ohne Zustimmung Deiner Person.',
  'agents.mcp.badParam': 'Ungültiger Wert für {name}.',
  'agents.mcp.pdfTooLarge': 'Das PDF ist größer als 5 MB. Bitte im Browser oder über die API öffnen.',
  'agents.mcp.binary': 'Die Antwort ist eine Datei ({type}, {bytes} Bytes). Bitte über die API herunterladen.',
  'agents.mcp.textTooLarge': 'Die Antwort ist größer als 1 MB. Bitte mit Filtern oder Seiten eingrenzen.',
  'agents.mcp.unknownTool': 'Unbekannte oder für dieses Token nicht erlaubte Operation: {name}',
  'agents.mcp.noToken': 'Der MCP-Zugang braucht ein Token.',
  'agents.mcp.noTokenDetail': 'Verbinde Deinen KI-Client mit dieser Adresse und melde Dich an, oder schick Authorization: Bearer ov_pat_… (erstellt unter Einstellungen → Agenten).',
  'problem.invalid-token.title': 'Das Token ist ungültig, abgelaufen oder widerrufen.',
  'problem.mcp-only-token.title': 'Dieses Token gilt nur für den MCP-Zugang (/mcp).',
  'problem.token-rate-limited.title': 'Zu viele Anfragen mit diesem Token.',
  'problem.read-only-token.title': 'Dieses Token darf nur lesen.',
  'problem.token-module-limited.title': 'Dieses Token ist auf bestimmte Bereiche beschränkt.',
  'problem.too-many-tokens.title': 'Höchstens 10 aktive Tokens.',
  'problem.too-many-tokens.detail': 'Widerrufe zuerst ein altes.',
  'problem.oauth-host.title': 'Diese Anfrage gehört zu einer anderen Organisation.',
  'problem.oauth-request.title': 'Die Anfrage des KI-Clients ist ungültig.',
  'problem.oauth-access.title': 'Der Client hat nur Lesen angefragt.',
} as const;

const en: Record<keyof typeof de, string> = {
  'agents.oauth.errorTitle': 'Connection not possible',
  'agents.oauth.errorAgain': 'Please start the connection again in your AI client.',
  'agents.mcp.guideTitle': 'Guide for agents',
  'agents.mcp.guide': `You act on behalf of exactly one person: the one who connected you. You see and may do what they see and may do, nothing more.

- Ask \`getAuthMe\` first: who am I, which rights, which organisation.
- Change nothing without your person's explicit consent. Actions that need a fresh confirmation stay in the browser.
- Errors come as RFC 9457 (\`title\`, \`detail\`, \`errors\` for invalid input). On 429 wait as many seconds as \`retry-after\` says.
- Dates are ISO 8601. Changing (PATCH) needs \`ifMatch\` with the version from the last answer.
- On writing POST calls set \`idempotencyKey\` and reuse the same one on a retry.
- Every call is listed in your person's log under Settings → Agents; they can disconnect you there at any time.`,
  'agents.mcp.productGuide': `## Packs, orders, quantities

- Packs and components: \`getPacks\`, \`postPacks\`, \`postPacksIdComponents\`.
- Orders: \`getOrders\`, \`postOrders\`. An order with an empty source or no weight stays an open point. It is not silently set to zero.
- Year book: \`getBookings\`. A new weighing is a new row. The booked weight stays.
- Create a report: \`postReports\`. Confirming it and fetching the files stays in the browser. The app uploads nothing to LUCID or to a system.
- The app does not license, register, or declare a pack compliant.
- What you create or change appears in the audit log with your person's name and the note "Agent: …".`,
  'agents.mcp.searchTool': 'Finds operations of the {product} API that this token may call (keyword or path, e.g. "persons", "tasks", "files"). Without a keyword: all of them.',
  'agents.mcp.searchQuery': 'Keyword, empty for all',
  'agents.mcp.describeTool': 'Shows the description and input schema of an operation (name from search_operations).',
  'agents.mcp.callTool': 'Calls an operation with your rights. Input under "input" as in describe_operation: path and query parameters as fields, JSON body under "body", for PATCH "ifMatch". Change nothing without your person\'s consent.',
  'agents.mcp.badParam': 'Invalid value for {name}.',
  'agents.mcp.pdfTooLarge': 'The PDF is larger than 5 MB. Please open it in the browser or through the API.',
  'agents.mcp.binary': 'The answer is a file ({type}, {bytes} bytes). Please download it through the API.',
  'agents.mcp.textTooLarge': 'The answer is larger than 1 MB. Please narrow it down with filters or pages.',
  'agents.mcp.unknownTool': 'Unknown operation, or not allowed for this token: {name}',
  'agents.mcp.noToken': 'The MCP access needs a token.',
  'agents.mcp.noTokenDetail': 'Connect your AI client to this address and sign in, or send Authorization: Bearer ov_pat_… (created under Settings → Agents).',
  'problem.invalid-token.title': 'The token is invalid, expired or revoked.',
  'problem.mcp-only-token.title': 'This token is valid only for the MCP access (/mcp).',
  'problem.token-rate-limited.title': 'Too many requests with this token.',
  'problem.read-only-token.title': 'This token may only read.',
  'problem.token-module-limited.title': 'This token is limited to certain areas.',
  'problem.too-many-tokens.title': 'At most 10 active tokens.',
  'problem.too-many-tokens.detail': 'Revoke an old one first.',
  'problem.oauth-host.title': 'This request belongs to another organisation.',
  'problem.oauth-request.title': 'The AI client\'s request is invalid.',
  'problem.oauth-access.title': 'The client asked to read only.',
};

export const agents = { de, en };
