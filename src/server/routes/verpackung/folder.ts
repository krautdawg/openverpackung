import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { attachInput, attachedFile, folderDto } from '../../../shared/verpackung/duties.ts';
import { audit } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { ProducerStatus } from '../../db.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import { orgToday } from '../../tenant.ts';
import { retainUntil } from '../../verpackung/retain.ts';
import { duties as copy } from '../../lang/catalog/verpackung/duties.ts';

const tags = ['documents'];
const idParam = z.object({ id: z.uuid() });

type CopyKey = keyof typeof copy.de;

function line(lang: 'de' | 'en', key: CopyKey) {
  return lang === 'en' ? copy.en[key] : copy.de[key];
}

/** Supplier sheets and files the person already has, held on the pack. No generated declaration. */
export const folderRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  app.get('/folder', { schema: { tags, summary: 'Ordner: Dateien an Packungen, ohne erzeugte Erklärung', response: { 200: folderDto } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'documents', 'read');
    const profile = await db.selectFrom('packaging_profile').select('producer_status').where('organization_id', '=', actor.organizationId).executeTakeFirst();
    const packs = await db.selectFrom('pack').select(['id', 'name']).where('organization_id', '=', actor.organizationId).orderBy('name').execute();
    const files = await db
      .selectFrom('pack_file')
      .innerJoin('file', 'file.id', 'pack_file.file_id')
      .leftJoin('folder', 'folder.id', 'file.folder_id')
      .select(['pack_file.pack_id', 'file.id', 'file.name', 'file.retain_until', 'file.retention_class', 'file.size_bytes', 'folder.name as folder_name'])
      .where('pack_file.organization_id', '=', actor.organizationId)
      .where('file.retention_class', '=', 'voucher')
      .orderBy('file.name')
      .execute();
    return {
      producerRecorded: profile?.producer_status === 'recorded_yes',
      generatesDeclaration: false as const,
      saysConforms: false as const,
      packs: packs.map((pack) => ({
        id: pack.id,
        name: pack.name,
        files: files
          .filter((file) => file.pack_id === pack.id)
          .map((file) => ({
            id: file.id,
            name: file.name,
            retainUntil: String(file.retain_until).slice(0, 10),
            retentionClass: 'voucher' as const,
            sizeBytes: Number(file.size_bytes),
            bookingYear: /^Jahr (\d{4})$/.exec(file.folder_name ?? '')?.[1] ? Number(/^Jahr (\d{4})$/.exec(file.folder_name ?? '')?.[1]) : null,
          })),
      })),
    };
  });

  app.post(
    '/packs/:id/files',
    {
      schema: {
        tags,
        summary: 'Nachweis an eine Packung hängen. Die App erzeugt keine Konformitätserklärung.',
        params: idParam,
        body: attachInput,
        response: { 201: attachedFile },
      },
    },
    async (req, reply) => {
      const actor = requireActor(req);
      requirePermission(actor, 'documents', 'write');
      const lang = req.uiLang ?? 'de';
      if (req.body.generateDeclaration) {
        throw new Problem(409, 'not-generated', line(lang, 'verpackung.folder.notGenerated.title'), line(lang, 'verpackung.folder.notGenerated.detail'));
      }
      const fileId = req.body.fileId;
      if (!fileId) throw new Problem(400, 'validation', 'Die Eingaben sind nicht gültig.');
      const pack = await db.selectFrom('pack').select('id').where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).executeTakeFirst();
      if (!pack) throw notFound('Packung');
      const today = await orgToday(db, actor.organizationId);
      const year = req.body.year ?? Number(today.slice(0, 4));
      const reusable = req.body.reusable === undefined ? null : req.body.reusable;
      const saved = await db.transaction().execute(async (tx) => {
        const file = await tx.selectFrom('file').selectAll().where('id', '=', fileId).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
        if (!file || file.purpose !== 'document') throw notFound('Datei');
        if (file.person_id) throw new Problem(409, 'person-file', line(lang, 'verpackung.folder.personFile'));
        const held = await tx.selectFrom('pack_file').select('id').where('pack_id', '=', pack.id).where('file_id', '=', file.id).executeTakeFirst();
        if (held) throw new Problem(409, 'already-held', line(lang, 'verpackung.folder.alreadyHeld'));
        const profile = await tx.selectFrom('packaging_profile').select('producer_status').where('organization_id', '=', actor.organizationId).executeTakeFirst();
        const producer = (profile?.producer_status ?? 'unknown') as ProducerStatus;
        const until = retainUntil(year, producer, reusable);
        const keep = file.retain_until && file.retain_until > until ? file.retain_until : until;
        let folderId = file.folder_id;
        if (!folderId) {
          const name = `Jahr ${year}`;
          const existing = await tx.selectFrom('folder').select('id').where('organization_id', '=', actor.organizationId).where('parent_id', 'is', null).where('name', '=', name).executeTakeFirst();
          folderId = existing
            ? existing.id
            : (await tx.insertInto('folder').values({ organization_id: actor.organizationId, parent_id: null, name }).returning('id').executeTakeFirstOrThrow()).id;
        }
        await tx.updateTable('file').set({ retention_class: 'voucher', retain_until: keep, folder_id: folderId }).where('id', '=', file.id).execute();
        await tx.insertInto('pack_file').values({ organization_id: actor.organizationId, pack_id: pack.id, file_id: file.id }).execute();
        await audit(tx, actor.organizationId, actor, {
          action: 'file.updated',
          entityType: 'file',
          entityId: file.id,
          diff: { pack: [null, pack.id], retainUntil: [file.retain_until, keep], retention: [file.retention_class, 'voucher'] },
        });
        return { id: file.id, name: file.name, retainUntil: keep };
      });
      reply.status(201);
      return {
        id: saved.id,
        packId: pack.id,
        name: saved.name,
        retainUntil: saved.retainUntil,
        retentionClass: 'voucher' as const,
        bookingYear: year,
        generatesDeclaration: false as const,
        saysConforms: false as const,
      };
    },
  );
};
