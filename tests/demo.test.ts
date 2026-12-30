import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/server/config.ts';
import { DEMO_LOGIN, DEMO_STAFF_LOGIN } from '../src/server/demo/login.ts';
import { seedDemo, wipe } from '../src/server/demo/seed.ts';
import { migrate } from '../src/server/migrate.ts';
import { testDbUrl } from './global-setup.ts';
import { client, reset, setupOrganization, testApp } from './helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());
beforeEach(() => reset(ctx.db));

describe('demo mode', () => {
  it('loads the demo organisation, refuses a second load without reset, and never touches real data', async () => {
    const r = await seedDemo(ctx.db, { persons: 12 });
    expect(r.persons).toBe(12);
    expect((await ctx.db.selectFrom('organization').select('is_demo').executeTakeFirstOrThrow()).is_demo).toBe(true);
    expect((await ctx.db.selectFrom('task').select('id').execute()).length).toBeGreaterThan(0);
    await expect(seedDemo(ctx.db, { persons: 12 })).rejects.toThrow(/schon geladen/);
    await seedDemo(ctx.db, { reset: true, persons: 5 });
    expect(await ctx.db.selectFrom('person').select('id').execute()).toHaveLength(5);
    // Both public accounts sign in after a reset: an admin and a normal user.
    for (const [login, role] of [[DEMO_LOGIN, 'Admin'], [DEMO_STAFF_LOGIN, 'Mitarbeit']] as const) {
      const me = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: login });
      expect(me.statusCode, me.body).toBe(200);
      expect(me.json().roles).toEqual([role]);
    }

    await reset(ctx.db);
    await setupOrganization(ctx.app);
    await expect(seedDemo(ctx.db, { reset: true })).rejects.toThrow(/echte Daten/);
  }, 120_000);

  it('locks account and upload routes in the public demo', async () => {
    const cookie = (await setupOrganization(ctx.app)).cookie;
    const admin = client(ctx.app, { cookie });
    config.demoMode = true;
    try {
      expect((await admin.post('/api-tokens', { name: 'x', roleId: '01a00000-0000-7000-8000-000000000000' })).status).toBe(403);
      expect((await admin.post('/users', { name: 'X', email: 'x@example.org', grants: [] })).status).toBe(403);
      // The demo password is public: nobody may change it for everyone else.
      expect((await admin.post('/auth/password', { currentPassword: 'x', newPassword: 'ein-ganz-neues-passwort' })).status).toBe(403);
      expect((await admin.get('/users')).status).toBe(200);
      // Every byte upload is locked, whatever its route (Codex review of #11).
      const raw = (url: string) => ctx.app.inject({ method: 'POST', url: `/api/v1${url}`, headers: { cookie, 'content-type': 'application/octet-stream', 'x-file-name': 'a.pdf' }, payload: 'x' });
      expect((await raw('/files')).statusCode).toBe(403);
      // Percent-encoded paths route to the same handler and must hit the same lock.
      expect((await ctx.app.inject({ method: 'POST', url: '/api/v1/%75sers', headers: { cookie }, payload: { name: 'X', email: 'x@example.org', grants: [] } })).statusCode).toBe(403);
      // Nobody but the demo seed may run setup on a demo instance.
      await reset(ctx.db);
      expect((await ctx.app.inject({ method: 'POST', url: '/api/v1/setup', payload: { organizationName: 'Fremd', name: 'X Y', email: 'x@example.org', password: 'ein-langes-passwort' } })).statusCode).toBe(403);
    } finally {
      config.demoMode = false;
    }
  });

  it('tells the web app about the demo (both accounts, reset interval) only in demo mode', async () => {
    const off = (await ctx.app.inject({ url: '/api/v1/config' })).json();
    expect(off).toMatchObject({ demo: false, demoLogins: null, demoResetHours: null, language: 'de', languages: ['de', 'en'] });
    config.demoMode = true;
    try {
      const on = (await ctx.app.inject({ url: '/api/v1/config' })).json();
      expect(on.demo).toBe(true);
      expect(on.demoLogins.map((l: { role: string }) => l.role)).toEqual(['Admin', 'Mitarbeit']);
      expect(on.demoResetHours).toBe(config.demoResetHours);
    } finally {
      config.demoMode = false;
    }
  });

  it('keeps the migration ledger when wiping', async () => {
    await wipe(ctx.db);
    await expect(migrate(testDbUrl, () => {})).resolves.not.toThrow();
  });

  it('validates the reset interval and keeps the last reset across restarts', async () => {
    const { demoResetHours } = await import('../src/server/config.ts');
    expect(demoResetHours(undefined)).toBe(24);
    expect(demoResetHours('0')).toBe(0);
    expect(() => demoResetHours('24h')).toThrow(/ganze Zahl/);
    expect(() => demoResetHours('1000')).toThrow();
    const { markDemoReset, resetDemoIfDue } = await import('../src/server/demo/reset.ts');
    await markDemoReset(ctx.db);
    expect(await resetDemoIfDue(ctx.db, 24)).toBe(false);
    expect(await resetDemoIfDue(ctx.db, 0)).toBe(false);
  });
});
