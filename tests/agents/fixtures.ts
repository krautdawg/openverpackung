import { client, setupOrganization, userWithRole, type testApp } from '../helpers.ts';

type Ctx = Awaited<ReturnType<typeof testApp>>;
export type Who = 'owner' | 'staff' | 'reader';

/** An organisation with one account per built-in role: Admin (owner), Mitarbeit (staff), Lesezugriff (reader). */
export async function agentOrg(ctx: Ctx) {
  const { cookie: owner, me } = await setupOrganization(ctx.app);
  const cookies: Record<Who, string> = {
    owner,
    staff: await userWithRole(ctx.app, owner, 'Mitarbeit', 'staff@example.org'),
    reader: await userWithRole(ctx.app, owner, 'Lesezugriff', 'reader@example.org'),
  };
  const userId = async (email: string) => (await ctx.db.selectFrom('app_user').select('id').where('email', '=', email).executeTakeFirstOrThrow()).id;
  const users: Record<Who, string> = { owner: me.id as string, staff: await userId('staff@example.org'), reader: await userId('reader@example.org') };
  return { cookies, users, as: (who: Who) => client(ctx.app, { cookie: cookies[who] }) };
}
