import { PrismaClient } from '@prisma/client';

let _prisma: PrismaClient | null = null;

/**
 * Lazily-initialized Prisma client. Reads DATABASE_URL at first access,
 * which allows test containers to set it before the client connects.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    if (!_prisma) {
      _prisma = new PrismaClient();
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (_prisma as any)[prop];
  },
});
