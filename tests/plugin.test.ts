import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The Claude plugin (decision D17): marketplace, plugin manifest, MCP config and skill fit together. */
const ROOT = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('Claude plugin', () => {
  it('lists every plugin of the marketplace with a manifest, an MCP server at /mcp and a skill', () => {
    const market = JSON.parse(read('.claude-plugin/marketplace.json')) as { plugins: { name: string; source: string }[] };
    expect(market.plugins.length).toBeGreaterThan(0);
    for (const p of market.plugins) {
      const manifest = JSON.parse(read(`${p.source}/.claude-plugin/plugin.json`)) as { name: string; userConfig: Record<string, unknown> };
      expect(manifest.name).toBe(p.name);
      const mcp = JSON.parse(read(`${p.source}/.mcp.json`)) as { mcpServers: Record<string, { type: string; url: string }> };
      const server = Object.values(mcp.mcpServers)[0]!;
      expect(server.type).toBe('http');
      const setting = server.url.match(/^\$\{user_config\.(\w+)\}\/mcp$/)?.[1];
      expect(setting && manifest.userConfig[setting], server.url).toBeTruthy();
      const skill = read(`${p.source}/skills/${p.name}/SKILL.md`);
      expect(skill).toMatch(new RegExp(`^---\\nname: ${p.name}\\ndescription: .+\\n---\\n`));
    }
  });
});
