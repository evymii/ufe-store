import { env } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./config/prisma";
import { syncStaffAccount } from "./modules/auth/staff-account";
import { createApp } from "./app";

async function main() {
  await prisma.$connect();
  const staff = await syncStaffAccount();
  if (staff !== "unchanged") logger.info(`Staff account: ${staff}`);
  const server = createApp().listen(env.API_PORT, (err?: Error) => {
    // Express 5 passes listen errors (e.g. EADDRINUSE) to this callback.
    if (err) {
      logger.fatal(err, `Could not listen on port ${env.API_PORT}`);
      process.exit(1);
    }
    logger.info(`API listening on http://localhost:${env.API_PORT}/api`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal(err, "Failed to start API");
  process.exit(1);
});
