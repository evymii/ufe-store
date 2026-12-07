import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

/**
 * Applies migrations to the dedicated test database. Non-destructive: tests create uniquely
 * named records per run instead of wiping the database.
 */
export default function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? "postgresql://macbook@localhost:5432/ums_test?schema=public";
  if (!/test/.test(url))
    throw new Error(`Refusing to run tests against a non-test database: ${url}`);
  execSync("pnpm exec prisma migrate deploy", {
    stdio: "pipe",
    // Both URLs: with only DATABASE_URL set, Prisma would take DIRECT_URL from .env (Neon).
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
  return () => rmSync("storage-test", { recursive: true, force: true });
}
