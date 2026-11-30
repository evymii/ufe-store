import type { Prisma } from "@prisma/client";
import {
  designDocumentSchema,
  validateDesignAgainstConfig,
  type DesignDocument,
  type DesignDto,
  type DesignSummaryDto,
  type ProductConfiguration,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";

const include = {
  product: { select: { name: true, slug: true } },
  versions: { orderBy: { version: "desc" }, take: 1 },
} satisfies Prisma.DesignInclude;
type DesignRow = Prisma.DesignGetPayload<{ include: typeof include }>;

const toSummary = (d: DesignRow): DesignSummaryDto => ({
  id: d.id,
  name: d.name,
  productId: d.productId,
  product: d.product,
  version: d.versions[0]?.version ?? 0,
  updatedAt: d.updatedAt.toISOString(),
});

const toDto = (d: DesignRow): DesignDto => {
  const v = d.versions[0];
  if (!v) throw AppError.notFound("Design version");
  return {
    ...toSummary(d),
    configVersion: v.configVersion,
    document: v.document as unknown as DesignDocument,
    createdAt: d.createdAt.toISOString(),
  };
};

/** Structural + configuration validation. The server is authoritative. */
async function validateDocument(raw: unknown): Promise<DesignDocument> {
  const parsed = designDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    throw AppError.badRequest(
      "Design document is invalid",
      parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  const doc = parsed.data;
  const release = await prisma.configurationRelease.findFirst({
    where: {
      productId: doc.productId,
      version: doc.configVersion,
      product: { deletedAt: null, status: "PUBLISHED" },
    },
  });
  if (!release)
    throw AppError.badRequest("Design targets a product configuration that is not available");
  const issues = validateDesignAgainstConfig(
    doc,
    release.snapshot as unknown as ProductConfiguration,
  );
  if (issues.length)
    throw AppError.unprocessable("Design does not satisfy the product's rules", issues);
  return doc;
}

export async function listMine(userId: string) {
  const rows = await prisma.design.findMany({
    where: { userId, deletedAt: null },
    include,
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return rows.map(toSummary);
}

export async function getMine(userId: string, id: string) {
  const d = await prisma.design.findFirst({ where: { id, userId, deletedAt: null }, include });
  if (!d) throw AppError.notFound("Design");
  return toDto(d);
}

export async function create(userId: string, name: string, raw: unknown) {
  const doc = await validateDocument(raw);
  const d = await prisma.design.create({
    data: {
      userId,
      name,
      productId: doc.productId,
      versions: {
        create: {
          version: 1,
          schemaVersion: doc.schemaVersion,
          configVersion: doc.configVersion,
          document: doc as unknown as Prisma.InputJsonValue,
        },
      },
    },
    include,
  });
  return toDto(d);
}

/** Saving appends an immutable DesignVersion (orders reference specific versions). */
export async function update(userId: string, id: string, name: string, raw: unknown) {
  const existing = await prisma.design.findFirst({
    where: { id, userId, deletedAt: null },
    include,
  });
  if (!existing) throw AppError.notFound("Design");
  const doc = await validateDocument(raw);
  if (doc.productId !== existing.productId)
    throw AppError.badRequest("A design cannot change product");
  const d = await prisma.$transaction(async (tx) => {
    const last = await tx.designVersion.findFirst({
      where: { designId: id },
      orderBy: { version: "desc" },
    });
    await tx.designVersion.create({
      data: {
        designId: id,
        version: (last?.version ?? 0) + 1,
        schemaVersion: doc.schemaVersion,
        configVersion: doc.configVersion,
        document: doc as unknown as Prisma.InputJsonValue,
      },
    });
    return tx.design.update({ where: { id }, data: { name }, include });
  });
  return toDto(d);
}

export async function remove(userId: string, id: string) {
  const existing = await prisma.design.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw AppError.notFound("Design");
  await prisma.design.update({ where: { id }, data: { deletedAt: new Date() } });
}
