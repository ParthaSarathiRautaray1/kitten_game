import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { parseServerEnv } from "@/lib/env";

/**
 * Prisma client singleton, created lazily on first use.
 *
 * - Prisma 7 talks to PostgreSQL through a driver adapter (node-postgres).
 * - Lazy creation means importing this module never requires DATABASE_URL
 *   (build steps and unit tests can import server code safely).
 * - In development Next.js hot-reloads modules, so the instance is cached on
 *   `globalThis` to avoid exhausting the connection pool.
 */
function createPrismaClient(): PrismaClient {
  const env = parseServerEnv();
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
  return new PrismaClient({
    adapter,
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
  }
  return client;
}
