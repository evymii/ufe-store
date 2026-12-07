import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import {
  designDocumentSchema,
  DESIGN_SHARING,
  modelGarmentId,
  modelGarmentSlug,
  modelIdOfGarment,
  validateDesignAgainstConfig,
  type AdminDesignReviewDto,
  type DesignDocument,
  type DesignDto,
  type DesignSaveInput,
  type DesignSharing,
  type DesignSummaryDto,
  type ProductConfiguration,
  type PublicDesignDetailDto,
  type PublicDesignDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { assetUrl, storeAsset } from "../assets/asset.service";
import { audit } from "../audit/audit.service";
import { modelConfiguration } from "../studio/studio.service";

const include = {
  product: { select: { name: true, slug: true } },
  model: { select: { name: true } },
  versions: { orderBy: { version: "desc" }, take: 1 },
} satisfies Prisma.DesignInclude;
type DesignRow = Prisma.DesignGetPayload<{ include: typeof include }>;

/** The garment a design is on, as the editor addresses it (product, or model without one). */
const garmentOf = (d: DesignRow) =>
  d.modelId
    ? {
        productId: modelGarmentId(d.modelId),
        product: { name: d.model?.name ?? "", slug: modelGarmentSlug(d.modelId) },
      }
    : { productId: d.productId!, product: d.product! };

const toSummary = (d: DesignRow): DesignSummaryDto => ({
  id: d.id,
  name: d.name,
  ...garmentOf(d),
  version: d.versions[0]?.version ?? 0,
  sharing: d.sharing,
  inGallery: d.publicVersion !== null,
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
  const modelId = modelIdOfGarment(doc.productId);
  if (modelId) {
    const config = await modelConfiguration(modelId).catch(() => null);
    if (!config || config.version !== doc.configVersion)
      throw AppError.badRequest("Design targets a 3D model that is not available");
    const issues = validateDesignAgainstConfig(doc, config);
    if (issues.length)
      throw AppError.unprocessable("Design does not satisfy the model's rules", issues);
    return doc;
  }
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

/** The gallery preview sent with a share request, stored as an image asset. */
async function storePreview(userId: string, dataUrl: string | undefined) {
  if (!dataUrl) return null;
  const buffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const asset = await storeAsset({
    kind: "IMAGE",
    buffer,
    originalName: "design-preview.jpg",
    userId,
  });
  return asset.id;
}

/**
 * What a save does to sharing. Asking to share puts the saved version up for review (the
 * gallery keeps showing the last approved version meanwhile); making it private takes it out
 * of the gallery at once; a save without a choice changes nothing.
 */
function sharingAfterSave(choice: DesignSaveInput["sharing"], version: number) {
  if (choice === "PUBLIC")
    return { sharing: "PENDING" as const, sharedVersion: version, reviewedAt: null };
  if (choice === "PRIVATE")
    return { sharing: "PRIVATE" as const, sharedVersion: null, publicVersion: null };
  return {};
}

export async function create(userId: string, input: DesignSaveInput) {
  const doc = await validateDocument(input.document);
  const previewAssetId =
    input.sharing === "PUBLIC" ? await storePreview(userId, input.preview) : null;
  const d = await prisma.design.create({
    data: {
      userId,
      name: input.name,
      ...sharingAfterSave(input.sharing, 1),
      ...(modelIdOfGarment(doc.productId)
        ? { modelId: modelIdOfGarment(doc.productId) }
        : { productId: doc.productId }),
      versions: {
        create: {
          version: 1,
          schemaVersion: doc.schemaVersion,
          configVersion: doc.configVersion,
          document: doc as unknown as Prisma.InputJsonValue,
          previewAssetId,
        },
      },
    },
    include,
  });
  return toDto(d);
}

/** Saving appends an immutable DesignVersion (orders reference specific versions). */
export async function update(userId: string, id: string, input: DesignSaveInput) {
  const existing = await prisma.design.findFirst({
    where: { id, userId, deletedAt: null },
    include,
  });
  if (!existing) throw AppError.notFound("Design");
  const doc = await validateDocument(input.document);
  if (doc.productId !== garmentOf(existing).productId)
    throw AppError.badRequest("A design cannot change product");
  const previewAssetId =
    input.sharing === "PUBLIC" ? await storePreview(userId, input.preview) : null;
  const d = await prisma.$transaction(async (tx) => {
    const last = await tx.designVersion.findFirst({
      where: { designId: id },
      orderBy: { version: "desc" },
    });
    const version = (last?.version ?? 0) + 1;
    await tx.designVersion.create({
      data: {
        designId: id,
        version,
        schemaVersion: doc.schemaVersion,
        configVersion: doc.configVersion,
        document: doc as unknown as Prisma.InputJsonValue,
        previewAssetId,
      },
    });
    return tx.design.update({
      where: { id },
      data: { name: input.name, ...sharingAfterSave(input.sharing, version) },
      include,
    });
  });
  return toDto(d);
}

export async function remove(userId: string, id: string) {
  const existing = await prisma.design.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw AppError.notFound("Design");
  await prisma.design.update({ where: { id }, data: { deletedAt: new Date() } });
}

/* ----------------------------------------------------------------------------------------------
 * Sharing: the public gallery and staff review
 * --------------------------------------------------------------------------------------------*/

const sharedInclude = {
  product: { select: { name: true, slug: true } },
  model: { select: { name: true } },
  user: { select: { name: true, email: true } },
} satisfies Prisma.DesignInclude;
type SharedRow = Prisma.DesignGetPayload<{ include: typeof sharedInclude }>;

/** The listed version of each design (approved or under review), with its preview. */
async function versionsOf(rows: SharedRow[], pick: (d: SharedRow) => number | null) {
  const wanted = rows
    .map((d) => ({ designId: d.id, version: pick(d) }))
    .filter((w): w is { designId: string; version: number } => w.version !== null);
  if (!wanted.length) return new Map<string, VersionWithPreview>();
  const versions = await prisma.designVersion.findMany({
    where: { OR: wanted },
    include: { preview: true },
  });
  return new Map(versions.map((v) => [v.designId, v]));
}
type VersionWithPreview = Prisma.DesignVersionGetPayload<{ include: { preview: true } }>;

const garmentName = (d: SharedRow) =>
  d.modelId
    ? { name: d.model?.name ?? "", slug: modelGarmentSlug(d.modelId) }
    : { name: d.product?.name ?? "", slug: d.product?.slug ?? "" };

const GALLERY_LIMIT = 120;

const toPublic = (d: SharedRow, v: VersionWithPreview | undefined): PublicDesignDto => ({
  id: d.id,
  name: d.name,
  product: garmentName(d),
  previewUrl: v?.preview ? assetUrl(v.preview) : null,
  author: d.user.name.trim().split(/\s+/)[0] || null,
  approvedAt: (d.reviewedAt ?? d.updatedAt).toISOString(),
});

/** One approved design with its approved document, to start a new design from. */
export async function getPublic(id: string): Promise<PublicDesignDetailDto> {
  const d = await prisma.design.findFirst({
    where: { id, publicVersion: { not: null }, deletedAt: null },
    include: sharedInclude,
  });
  if (!d) throw AppError.notFound("Design");
  const v = (await versionsOf([d], (x) => x.publicVersion)).get(d.id);
  if (!v) throw AppError.notFound("Design");
  return {
    ...toPublic(d, v),
    productId: d.modelId ? modelGarmentId(d.modelId) : d.productId!,
    configVersion: v.configVersion,
    document: v.document as unknown as DesignDocument,
  };
}

/** Approved designs, newest approval first: their approved version only. */
export async function listGallery(): Promise<PublicDesignDto[]> {
  const rows = await prisma.design.findMany({
    where: { publicVersion: { not: null }, deletedAt: null },
    include: sharedInclude,
    orderBy: { reviewedAt: "desc" },
    take: GALLERY_LIMIT,
  });
  const versions = await versionsOf(rows, (d) => d.publicVersion);
  return rows.map((d) => toPublic(d, versions.get(d.id)));
}

const isSharing = (v: unknown): v is DesignSharing =>
  (DESIGN_SHARING as readonly unknown[]).includes(v);

/** Share requests for staff (default: waiting for review), oldest request first. */
export async function listForReview(status: unknown): Promise<AdminDesignReviewDto[]> {
  const sharing: DesignSharing = isSharing(status) && status !== "PRIVATE" ? status : "PENDING";
  const rows = await prisma.design.findMany({
    where: { sharing, deletedAt: null },
    include: sharedInclude,
    orderBy: { updatedAt: "asc" },
    take: 200,
  });
  const versions = await versionsOf(rows, (d) => d.sharedVersion ?? d.publicVersion);
  const logoIds = new Set<string>();
  for (const v of versions.values())
    for (const el of (v.document as unknown as DesignDocument).elements)
      if (el.type === "logo") logoIds.add(el.logoId);
  const logos = new Map(
    (
      await prisma.logo.findMany({
        where: { id: { in: [...logoIds] } },
        select: { id: true, name: true },
      })
    ).map((l) => [l.id, l.name]),
  );
  return rows.map((d) => {
    const v = versions.get(d.id);
    const elements = v ? (v.document as unknown as DesignDocument).elements : [];
    return {
      id: d.id,
      name: d.name,
      product: garmentName(d),
      owner: { name: d.user.name || null, email: d.user.email },
      sharing: d.sharing,
      version: v?.version ?? 0,
      previewUrl: v?.preview ? assetUrl(v.preview) : null,
      texts: elements.flatMap((e) => (e.type === "text" ? [e.text] : [])),
      logos: elements.flatMap((e) => (e.type === "logo" ? [logos.get(e.logoId) ?? e.logoId] : [])),
      requestedAt: (v?.createdAt ?? d.updatedAt).toISOString(),
      reviewedAt: d.reviewedAt?.toISOString() ?? null,
    };
  });
}

async function reviewable(id: string) {
  const d = await prisma.design.findFirst({ where: { id, deletedAt: null } });
  if (!d) throw AppError.notFound("Design");
  return d;
}

/** Puts the version under review in the gallery. Repeating it is harmless. */
export async function approve(req: Pick<Request, "user" | "ip">, id: string) {
  const d = await reviewable(id);
  if (d.sharing === "PUBLIC" && d.sharedVersion === null) return;
  if (d.sharing !== "PENDING" || d.sharedVersion === null)
    throw AppError.conflict("Only a design waiting for review can be approved");
  await prisma.design.update({
    where: { id },
    data: {
      sharing: "PUBLIC",
      publicVersion: d.sharedVersion,
      sharedVersion: null,
      reviewedAt: new Date(),
    },
  });
  await audit(req, "design.approve", "Design", id, { version: d.sharedVersion });
}

/** Declines a share request, or takes a public design out of the gallery. */
export async function reject(req: Pick<Request, "user" | "ip">, id: string) {
  const d = await reviewable(id);
  if (d.sharing === "REJECTED") return;
  if (d.sharing === "PRIVATE") throw AppError.conflict("This design is not shared");
  await prisma.design.update({
    where: { id },
    data: { sharing: "REJECTED", sharedVersion: null, publicVersion: null, reviewedAt: new Date() },
  });
  await audit(req, "design.reject", "Design", id, { from: d.sharing });
}
