// Writes docs/tools.md from the API. `--check` writes nothing and fails when the file is stale.
import { readFileSync, writeFileSync } from 'node:fs';

process.env.DATABASE_URL ??= 'postgres://docs@127.0.0.1:1/docs';
const { buildApp } = await import('../src/server/app.ts');
const { createDb } = await import('../src/server/db.ts');
const { toolsFrom } = await import('../src/server/agents/mcp.ts');

const FILE = new URL('../docs/tools.md', import.meta.url);
const db = createDb(process.env.DATABASE_URL);
const app = await buildApp(db, { serveWeb: false });
await app.ready();
const tools = toolsFrom(app.swagger() as unknown as Parameters<typeof toolsFrom>[0]);
await app.close();
await db.destroy();

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const out = [
  '# Werkzeuge des MCP-Servers · Tools of the MCP server',
  '',
  `${tools.length} Operationen kann ein KI-Assistent höchstens aufrufen, jede mit den Rechten der Person, die ihn verbunden hat. Einlesen und das Bestätigen einer Ausgabe fehlen hier, weil der Server sie vor dem Assistenten verbirgt. Was eine Person frisch bestätigen muss, lehnt der Server trotzdem ab. Ein- und Ausgaben: \`/api/docs\` jeder Installation. Einrichten: [agents.md](agents.md).`,
  '',
  `An AI assistant can call at most these ${tools.length} operations, each with the rights of the person who connected it. Import and confirming an export are hidden from the assistant. Actions a person must confirm afresh are still refused. The descriptions are in German, as the server sends them. Setup: [agents.md](agents.md#english).`,
  '',
  'Erzeugt mit `npm run docs`, nicht von Hand ändern. Generated, do not edit.',
];
for (const tag of new Set(tools.map((t) => t.tag))) {
  out.push('', `## ${tag ?? 'ohne Gruppe'}`, '', '| Werkzeug · Tool | Was es tut · What it does | Schreibt · Writes |', '|---|---|---|');
  for (const t of tools.filter((x) => x.tag === tag)) out.push(`| \`${t.name}\` | ${cell(t.description)} | ${t.method === 'GET' ? '' : 'ja · yes'} |`);
}
const text = out.join('\n') + '\n';

let old = '';
try { old = readFileSync(FILE, 'utf8'); } catch { /* first run */ }
if (process.argv.includes('--check')) {
  if (old !== text) {
    console.error('docs/tools.md ist veraltet. Führ npm run docs aus und committe das Ergebnis.');
    process.exit(1);
  }
} else writeFileSync(FILE, text);
