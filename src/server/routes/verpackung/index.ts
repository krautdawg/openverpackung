import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { bookingRoutes } from './bookings.ts';
import { dutyRoutes } from './duties.ts';
import { folderRoutes } from './folder.ts';
import { importRoutes } from './imports.ts';
import { openPointRoutes } from './openPoints.ts';
import { orderRoutes } from './orders.ts';
import { packRoutes } from './packs.ts';
import { profileRoutes } from './profile.ts';
import { reportRoutes } from './reports.ts';
import { systemRoutes } from './systems.ts';

export const verpackungRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(profileRoutes);
  await app.register(systemRoutes);
  await app.register(packRoutes);
  await app.register(orderRoutes);
  await app.register(importRoutes);
  await app.register(bookingRoutes);
  await app.register(openPointRoutes);
  await app.register(reportRoutes);
  await app.register(dutyRoutes);
  await app.register(folderRoutes);
};
