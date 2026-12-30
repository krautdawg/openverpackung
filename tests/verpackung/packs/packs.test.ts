import { describe, expect, it } from 'vitest';
import { formatGrams, milligramsFromGrams, componentBookable } from '../../../src/shared/verpackung/packs.ts';
import { writeBooking } from '../../../src/server/verpackung/book.ts';
import { OPERATOR_GUIDE, registrationDisagrees } from '../../../src/server/verpackung/operators.ts';
import { client, setupOrganization, testApp, userWithRole } from '../../helpers.ts';

const PLACEHOLDER = 'DE' + '0000000000001';

describe('pack weights', () => {
  it('reads grams with a comma and does not treat a missing source as bookable', () => {
    expect(milligramsFromGrams('180,000')).toBe(180_000);
    expect(milligramsFromGrams('12,500')).toBe(12_500);
    expect(milligramsFromGrams('180.000', '.')).toBe(180_000);
    expect(milligramsFromGrams('')).toBeNull();
    expect(milligramsFromGrams('180.000')).toBeUndefined();
    expect(formatGrams(180_000)).toBe('180,000');
    expect(componentBookable({ source: 'none', milligrams: 12_500 })).toBe(false);
    expect(componentBookable({ source: 'weighed', milligrams: null })).toBe(false);
    expect(componentBookable({ source: 'weighed', milligrams: 180_000 })).toBe(true);
  });

  it('keeps the operator guide as a dated help list and does not suggest the sample id', () => {
    expect(OPERATOR_GUIDE.version).toBe('1.3');
    expect(OPERATOR_GUIDE.issuedOn).toBe('2026-08-12');
    expect(OPERATOR_GUIDE.readOn).toBe('2026-12-28');
    expect(OPERATOR_GUIDE.closedLegalList).toBe(false);
    expect(OPERATOR_GUIDE.rows).toHaveLength(14);
    expect(OPERATOR_GUIDE.rows.map((row) => row.operatorId)).not.toContain(PLACEHOLDER);
    expect(OPERATOR_GUIDE.rows.map((row) => row.operatorId)).not.toContain('DE1111111111111');
    expect(registrationDisagrees('BEISPIEL', ['BEISPIEL'])).toBe(false);
    expect(registrationDisagrees('BEISPIEL', ['ANDERS'])).toBe(true);
    expect(registrationDisagrees(null, [null])).toBe(false);
  });
});

describe('packs and participation', () => {
  it('stores two roles, refuses a bad operator id, and does not rewrite a booked weight', async () => {
    const ctx = await testApp();
    try {
      const { cookie } = await setupOrganization(ctx.app);
      const admin = client(ctx.app, { cookie });
      const reader = client(ctx.app, { cookie: await userWithRole(ctx.app, cookie, 'Lesezugriff', 'lesen@example.org') });

      const fresh = await admin.get('/packaging/profile');
      expect(fresh.status).toBe(200);
      expect(fresh.body).toMatchObject({ producerStatus: 'unknown', manufacturerStatus: 'unknown', servicePackOnly: false, lucidRegistrationNumber: null });
      expect(JSON.stringify(fresh.body)).not.toContain(PLACEHOLDER);
      expect(fresh.body).not.toHaveProperty('password');

      const saved = await admin.put('/packaging/profile', {
        producerStatus: 'unknown',
        manufacturerStatus: 'recorded_yes',
        lucidRegistrationNumber: 'BEISPIEL-NICHT-ECHT',
        servicePackOnly: true,
        defaultShippingPackId: null,
      });
      expect(saved.status).toBe(200);
      expect(saved.body).toMatchObject({ producerStatus: 'unknown', manufacturerStatus: 'recorded_yes', servicePackOnly: true, lucidRegistrationNumber: 'BEISPIEL-NICHT-ECHT' });
      expect(saved.body).not.toHaveProperty('released');
      expect(saved.body).not.toHaveProperty('licensed');
      expect((await reader.put('/packaging/profile', {
        producerStatus: 'unknown',
        manufacturerStatus: 'unknown',
        lucidRegistrationNumber: null,
        servicePackOnly: false,
        defaultShippingPackId: null,
      })).status).toBe(403);

      const guide = await admin.get('/packaging/systems');
      expect(guide.status).toBe(200);
      expect(guide.body.guide.readOn).toBe('2026-12-28');
      expect(JSON.stringify(guide.body.guide)).not.toContain(PLACEHOLDER);
      expect((await admin.post('/packaging/systems', { operatorId: 'de6005779374130', validFrom: '2027-01-01' })).status).toBe(400);
      const system = await admin.post('/packaging/systems', { operatorId: 'DE6005779374130', registrationNumber: 'BEISPIEL-NICHT-ECHT', validFrom: '2027-01-01' });
      expect(system.status).toBe(201);
      expect(system.body.operatorId).toBe('DE6005779374130');
      expect(system.body.knownFromGuide).toBe(true);
      expect((await admin.post('/packaging/systems', { operatorId: 'DE6005779374130', validFrom: '2027-01-01' })).status).toBe(409);
      const other = await admin.post('/packaging/systems', { operatorId: 'DE6005973594801', registrationNumber: 'ANDERS', validFrom: '2027-01-01' });
      expect(other.status).toBe(201);
      const disagreed = await admin.get('/packaging/profile');
      expect(disagreed.body.numbersDisagree).toBe(true);

      const missingMatch = await ctx.app.inject({ method: 'PATCH', url: `/api/v1/packaging/systems/${system.body.id}`, headers: { cookie }, payload: { validTo: '2027-12-31' } });
      expect(missingMatch.statusCode).toBe(428);
      const patched = await admin.patch(`/packaging/systems/${system.body.id}`, { validTo: '2027-12-31' });
      expect(patched.status).toBe(200);
      expect(patched.body.validTo).toBe('2027-12-31');

      const pack = await admin.post('/packs', { name: 'KARTON-S', kind: 'shipping', sku: 'KARTON-S', validFrom: '2027-01-01' });
      expect(pack.status).toBe(201);
      expect((await reader.post('/packs', { name: 'Nein', kind: 'product', validFrom: '2027-01-01' })).status).toBe(403);
      const oldCode = await admin.post(`/packs/${pack.body.id}/components`, { name: 'Karton', materialCode: '60000', milligrams: 180_000, source: 'weighed', validFrom: '2027-01-01' });
      expect(oldCode.status).toBe(422);
      expect(oldCode.body.detail).toContain('68000');
      const early = await admin.post(`/packs/${pack.body.id}/components`, { name: 'Karton', materialCode: '68000', milligrams: 180_000, source: 'weighed', validFrom: '2026-06-01' });
      expect(early.status).toBe(422);
      expect(early.body.detail).toContain('60000');
      expect((await admin.post(`/packs/${pack.body.id}/components`, { name: 'Becher', materialCode: '39000', milligrams: 1_000, source: 'weighed', validFrom: '2027-01-01' })).status).toBe(422);

      const first = await admin.post(`/packs/${pack.body.id}/components`, { name: 'Karton', materialCode: '20000', milligrams: 180_000, source: 'weighed', validFrom: '2027-01-01' });
      expect(first.status).toBe(201);
      expect(first.body.bookable).toBe(true);
      const open = await admin.post(`/packs/${pack.body.id}/components`, { name: 'Becher', materialCode: '50000', milligrams: 12_500, source: 'none', validFrom: '2027-01-01' });
      expect(open.status).toBe(201);
      expect(open.body.bookable).toBe(false);
      const user = await ctx.db.selectFrom('app_user').select(['id', 'name', 'organization_id']).where('email', '=', 'erika@example.org').executeTakeFirstOrThrow();
      const actor = { kind: 'user' as const, id: user.id, userId: user.id, name: user.name, organizationId: user.organization_id, grants: [] };
      await expect(writeBooking(ctx.db, actor, {
        year: 2027,
        systemId: system.body.id,
        materialCode: '50000',
        milligrams: 12_500,
        sourceKind: 'piece',
        packComponentId: open.body.id,
        count: 1,
      })).rejects.toThrow(/cannot be booked/);

      const booked = await writeBooking(ctx.db, actor, {
        year: 2027,
        systemId: system.body.id,
        materialCode: '20000',
        milligrams: 180_000,
        sourceKind: 'piece',
        packComponentId: first.body.id,
        count: 1,
      });
      const second = await admin.post(`/packs/${pack.body.id}/components`, { name: 'Karton', materialCode: '20000', milligrams: 190_000, source: 'weighed', validFrom: '2027-06-01' });
      expect(second.status).toBe(201);
      expect(second.body.milligrams).toBe(190_000);
      const detail = await admin.get(`/packs/${pack.body.id}`);
      const kept = detail.body.components.find((row: { id: string }) => row.id === first.body.id);
      expect(kept.milligrams).toBe(180_000);
      expect(kept.supersededAt).toBeTruthy();
      const booking = await ctx.db.selectFrom('booking').select('milligrams').where('id', '=', booked.id).executeTakeFirstOrThrow();
      expect(booking.milligrams).toBe(180_000);
      const stale = await ctx.app.inject({
        method: 'PATCH',
        url: `/api/v1/packs/${pack.body.id}`,
        headers: { cookie, 'if-match': '"not-the-version"' },
        payload: { name: 'KARTON-ALT' },
      });
      expect(stale.statusCode).toBe(412);
    } finally {
      await ctx.close();
    }
  });
});
