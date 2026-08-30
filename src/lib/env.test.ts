import { describe, expect, it } from "vitest";
import { parseClientEnv, parseServerEnv } from "./env";

describe("parseServerEnv", () => {
  it("accepts a valid PostgreSQL DATABASE_URL", () => {
    const env = parseServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    });
    expect(env.DATABASE_URL).toContain("postgresql://");
    expect(env.NODE_ENV).toBe("test");
  });

  it("defaults NODE_ENV to development", () => {
    const env = parseServerEnv({ DATABASE_URL: "postgres://u:p@host/db" });
    expect(env.NODE_ENV).toBe("development");
  });

  it("rejects a missing DATABASE_URL with a readable message", () => {
    expect(() => parseServerEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() => parseServerEnv({ DATABASE_URL: "mysql://u:p@host/db" })).toThrow(/PostgreSQL/);
  });

  it("requires SESSION_SECRET in production only", () => {
    const base = { DATABASE_URL: "postgres://u:p@host/db" };
    expect(parseServerEnv({ ...base, NODE_ENV: "development" }).SESSION_SECRET).toBeUndefined();
    expect(() => parseServerEnv({ ...base, NODE_ENV: "production" })).toThrow(/SESSION_SECRET/);
    expect(
      parseServerEnv({ ...base, NODE_ENV: "production", SESSION_SECRET: "x".repeat(32) })
        .SESSION_SECRET,
    ).toHaveLength(32);
  });

  it("rejects a short SESSION_SECRET", () => {
    expect(() =>
      parseServerEnv({ DATABASE_URL: "postgres://u:p@host/db", SESSION_SECRET: "short" }),
    ).toThrow(/32 characters/);
  });
});

describe("parseClientEnv", () => {
  it("defaults NEXT_PUBLIC_APP_URL to localhost", () => {
    expect(parseClientEnv({}).NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("rejects an invalid URL", () => {
    expect(() => parseClientEnv({ NEXT_PUBLIC_APP_URL: "not-a-url" })).toThrow(
      /NEXT_PUBLIC_APP_URL/,
    );
  });
});
