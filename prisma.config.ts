import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI configuration (Prisma 7 style).
 * The connection string is read from the environment so it is never
 * committed. See `.env.example` for the expected variables.
 */
const databaseUrl = process.env["DATABASE_URL"];

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    ...(databaseUrl ? { url: databaseUrl } : {}),
  },
});
