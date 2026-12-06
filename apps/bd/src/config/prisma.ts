import { PrismaClient } from "@prisma/client";
import { env } from "./env";

/**
 * Multi-step writes (copying a 3D setup, publishing a release, placing an order) run many queries
 * in one transaction; each is a network round trip to Neon. The limits leave room for a slow
 * link (a laptop far from the database) instead of failing midway.
 */
export const prisma = new PrismaClient({
  log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  transactionOptions: { maxWait: 10_000, timeout: 30_000 },
});
