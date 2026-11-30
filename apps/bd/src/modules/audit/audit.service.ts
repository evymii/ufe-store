import type { Prisma } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "../../config/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

/** Records an administrative action. Pass the transaction client when inside a transaction. */
export async function audit(
  req: Pick<Request, "user" | "ip">,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Prisma.InputJsonValue,
  db: Db = prisma,
) {
  await db.auditLog.create({
    data: {
      actorId: req.user?.id ?? null,
      action,
      entityType,
      entityId,
      metadata: metadata ?? undefined,
      ip: req.ip ?? null,
    },
  });
}
