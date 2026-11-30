import type { AuditLogDto, DashboardStatsDto } from "@ums/shared";
import type { Prisma } from "@prisma/client";
import { orderStats } from "../orders/orders.service";
import { prisma } from "../../config/prisma";

const auditInclude = {
  actor: { select: { id: true, email: true } },
} satisfies Prisma.AuditLogInclude;

const toAuditDto = (
  a: Prisma.AuditLogGetPayload<{ include: typeof auditInclude }>,
): AuditLogDto => ({
  id: a.id,
  action: a.action,
  entityType: a.entityType,
  entityId: a.entityId,
  actor: a.actor,
  metadata: a.metadata,
  createdAt: a.createdAt.toISOString(),
});

export async function dashboard(): Promise<DashboardStatsDto> {
  const orders = await orderStats();
  const [
    productsTotal,
    productsPublished,
    logos,
    fonts,
    colors,
    modelsTotal,
    modelsValid,
    customers,
    designs,
    recent,
  ] = await prisma.$transaction([
    prisma.product.count({ where: { deletedAt: null } }),
    prisma.product.count({ where: { deletedAt: null, status: "PUBLISHED" } }),
    prisma.logo.count({ where: { deletedAt: null } }),
    prisma.font.count({ where: { deletedAt: null } }),
    prisma.color.count({ where: { deletedAt: null } }),
    prisma.productModel.count({ where: { deletedAt: null } }),
    prisma.productModel.count({ where: { deletedAt: null, status: "VALID" } }),
    prisma.user.count({ where: { deletedAt: null, role: "CUSTOMER" } }),
    prisma.design.count({ where: { deletedAt: null } }),
    prisma.auditLog.findMany({ include: auditInclude, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return {
    products: { total: productsTotal, published: productsPublished },
    logos,
    fonts,
    colors,
    models: { total: modelsTotal, valid: modelsValid },
    customers,
    designs,
    orders,
    recentAudit: recent.map(toAuditDto),
  };
}

export async function auditLogs(page: number, pageSize: number, entityType?: string) {
  const where: Prisma.AuditLogWhereInput = entityType ? { entityType } : {};
  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: auditInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { rows: rows.map(toAuditDto), total };
}

export async function customers(page: number, pageSize: number, q?: string) {
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    role: "CUSTOMER",
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        _count: { select: { designs: { where: { deletedAt: null } }, orders: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  return {
    rows: rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      createdAt: u.createdAt.toISOString(),
      designCount: u._count.designs,
      orderCount: u._count.orders,
    })),
    total,
  };
}
