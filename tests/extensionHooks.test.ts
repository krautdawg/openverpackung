import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server/app.ts';
import { BRAND } from '../src/shared/brand.ts';
import { config } from '../src/server/config.ts';
import { extensions, type ServerExtension } from '../src/server/extensions.ts';
import { Problem } from '../src/server/http/problem.ts';
import { jobLabel } from '../src/server/jobs/worker.ts';
import type { Countable } from '../src/server/limits.ts';
import { migrate, MIGRATIONS_TABLE } from '../src/server/migrate.ts';
import { client, setupOrganization, testApp } from './helpers.ts';

// The extension points a fork uses, and that nothing changes while none is registered.
const testDbUrl = process.env.TEST_DATABASE_URL ?? 'postgres://openapps:openapps@127.0.0.1:55440/openverpackung_test';
const ctx = await testApp();
let cookie = '';
beforeAll(async () => {
  cookie = (await setupOrganization(ctx.app)).cookie;
});
afterAll(() => ctx.close());
const saved = { sourceArchive: config.sourceArchive, gitSha: config.gitSha };
afterEach(() => {
  extensions.length = 0;
  Object.assign(config, saved);
});

const use = (ext: Omit<ServerExtension, 'name'>) => extensions.push({ name: 'test', ...ext });
const upload = () => ctx.app.inject({ method: 'POST', url: '/api/v1/files', headers: { cookie, 'content-type': 'application/octet-stream', 'x-file-name': 'a.pdf' }, payload: 'abc' });

describe('limits', () => {
  it('asks assertCanAdd before a file is stored, and its Problem refuses', async () => {
    const asked: { what: Countable; bytes?: number }[] = [];
    use({ limits: { assertCanAdd: async ({ what, bytes }) => void asked.push({ what, bytes }) } });
    expect((await upload()).statusCode).toBe(201);
    expect(asked).toEqual([{ what: 'file', bytes: 3 }]);

    extensions.length = 0;
    use({ limits: { assertCanAdd: async () => { throw new Problem(402, 'limit', 'Grenze erreicht.'); } } });
    expect((await upload()).statusCode).toBe(402);
    expect(await ctx.db.selectFrom('file').select('id').execute()).toHaveLength(1);
  });

  it('lets writeGuard refuse every writing API request while reads go on', async () => {
    const api = client(ctx.app, { cookie });
    const seen: string[] = [];
    use({ limits: { writeGuard: async (req) => {
      seen.push(`${req.method} ${req.routeOptions.url} ${req.actor ? 'actor' : 'none'}`);
      throw new Problem(423, 'read-only', 'Nur lesen.');
    } } });
    expect((await api.post('/tasks', { title: 'Gesperrt' })).status).toBe(423);
    expect((await api.get('/tasks')).status).toBe(200);
    expect(seen).toEqual(['POST /api/v1/tasks actor']);
  });

  it('is a no-op without extensions', async () => {
    expect((await client(ctx.app, { cookie }).post('/tasks', { title: 'Ohne Grenze' })).status).toBe(201);
  });
});

describe('server extensions', () => {
  it('registers a plugin, refuses a bad config, labels its jobs', async () => {
    use({
      plugin: async (app) => {
        app.get('/ext-probe', async () => ({ ok: true }));
      },
      jobs: { ext_probe: { label: 'Probe', resultPath: '/probe', run: async () => ({}) } },
    });
    const app = await buildApp(ctx.db, { serveWeb: false });
    expect((await app.inject('/ext-probe')).json()).toEqual({ ok: true });
    await app.close();
    expect(jobLabel('ext_probe')).toBe('Probe');
    expect(jobLabel('full_export')).toBe('Gesamtexport');

    use({ checkConfig: () => { throw new Error('PROBE_KEY fehlt.'); } });
    await expect(buildApp(ctx.db, { serveWeb: false })).rejects.toThrow('PROBE_KEY fehlt.');
  });

  it('runs migrations from an extension folder after the built-in ones and refuses a repeated file name', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ext-mig-'));
    try {
      await writeFile(join(dir, 'zz_ext_probe.sql'), 'select 1;');
      use({ migrations: [dir] });
      await migrate(testDbUrl, () => {});
      expect(await ctx.db.selectFrom(MIGRATIONS_TABLE as 'job').select('name' as 'id').where('name' as 'id', '=', 'zz_ext_probe.sql').execute()).toHaveLength(1);
      await writeFile(join(dir, '0001_baseline.sql'), 'select 1;');
      await expect(migrate(testDbUrl, () => {})).rejects.toThrow('0001_baseline.sql exists twice');
    } finally {
      await ctx.db.deleteFrom(MIGRATIONS_TABLE as 'job').where('name' as 'id', '=', 'zz_ext_probe.sql').execute();
      await rm(dir, { recursive: true });
    }
  });
});

describe('GET /source', () => {
  it('answers a 404 problem without an archive and shows no link', async () => {
    config.sourceArchive = '/nonexistent/source.tar.gz';
    const res = await ctx.app.inject('/source');
    expect(res.statusCode).toBe(404);
    expect(res.json().title).toBe('Diese Installation hat kein Quellarchiv.');
    expect((await ctx.app.inject('/api/v1/config')).json().operator.sourceArchiveUrl).toBe('');
    expect((await ctx.app.inject('/?lang=de')).body).not.toContain('Quellcode dieser Version');
  });

  it('serves the archive without sign-in and links it in every footer', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'src-'));
    try {
      config.sourceArchive = join(dir, 'source.tar.gz');
      config.gitSha = '0123456789abcdef0123456789abcdef01234567';
      await writeFile(config.sourceArchive, Buffer.from([0x1f, 0x8b, 1, 2]));
      const res = await ctx.app.inject('/source');
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('application/gzip');
      expect(res.headers['content-disposition']).toBe(`attachment; filename="${BRAND.name.toLowerCase()}-0123456789ab.tar.gz"`);
      expect(res.headers['x-git-sha']).toBe(config.gitSha);
      expect(res.rawPayload).toEqual(Buffer.from([0x1f, 0x8b, 1, 2]));
      expect((await ctx.app.inject('/api/v1/config')).json().operator.sourceArchiveUrl).toBe('/source');
      expect((await ctx.app.inject('/?lang=de')).body).toContain('<a href="/source">Quellcode dieser Version</a>');
      expect((await ctx.app.inject('/?lang=en')).body).toContain('<a href="/source">Source code of this version</a>');
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
