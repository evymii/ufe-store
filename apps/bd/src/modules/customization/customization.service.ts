import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import type {
  AdminCustomizationDto,
  CustomizationInput,
  ProductConfiguration,
  PublishCheck,
  RegionDto,
  RegionInput,
  ZoneDto,
  ZoneInput,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { assertColorsExist } from "../logos/logos.service";
import { toModelDto } from "../models/models.service";
import {
  buildFromDraft,
  draftInclude,
  readAnchors,
  readLimits,
  readTools,
  resolveAssetUrls,
  snapshotsEqual,
} from "./configuration.builder";

type Db = Prisma.TransactionClient;

const toZoneDto = (z: Prisma.ProductZoneGetPayload<{ include: { colors: true } }>): ZoneDto => ({
  id: z.id,
  key: z.key,
  label: z.label,
  meshNames: z.meshNames,
  defaultColorId: z.defaultColorId,
  colorIds: [...z.colors].sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.colorId),
  sortOrder: z.sortOrder,
});

const toRegionDto = (r: Prisma.PlacementRegionGetPayload<object>): RegionDto => ({
  id: r.id,
  key: r.key,
  label: r.label,
  meshName: r.meshName,
  uvMin: [r.uMin, r.vMin],
  uvMax: [r.uMax, r.vMax],
  allowedTypes: r.allowedTypes.filter((t): t is "logo" | "text" => t === "logo" || t === "text"),
  maxElements: r.maxElements,
  sortOrder: r.sortOrder,
  anchors: readAnchors(r.anchors),
});

async function loadDraft(productId: string) {
  const p = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    include: {
      ...draftInclude,
      customization: {
        include: { model: { include: { asset: true, _count: { select: { configs: true } } } } },
      },
      releases: {
        orderBy: { version: "desc" },
        include: { publishedBy: { select: { email: true } } },
      },
    },
  });
  if (!p) throw AppError.notFound("Product");
  return p;
}

export interface RepublishResult {
  published: string[];
  skipped: { product: string; reason: string }[];
}

export async function getDraft(productId: string): Promise<AdminCustomizationDto> {
  const p = await loadDraft(productId);
  const cfg = p.customization;
  return {
    productId: p.id,
    modelId: cfg?.modelId ?? null,
    model: cfg?.model && !cfg.model.deletedAt ? toModelDto(cfg.model) : null,
    tools: readTools(cfg?.tools),
    limits: readLimits(cfg?.limits),
    logoIds: p.logos.map((l) => l.logoId),
    fontIds: p.fonts.map((f) => f.fontId),
    colorIds: p.colors.map((c) => c.colorId),
    zones: p.zones.map(toZoneDto),
    regions: p.regions.map(toRegionDto),
    draftUpdatedAt: (cfg?.updatedAt ?? p.updatedAt).toISOString(),
    releases: p.releases.map((r) => ({
      version: r.version,
      publishedAt: r.publishedAt.toISOString(),
      publishedBy: r.publishedBy?.email ?? null,
    })),
  };
}

export async function updateDraft(req: Request, productId: string, input: CustomizationInput) {
  await assertProduct(productId);
  await prisma.$transaction(async (tx) => {
    if (input.modelId) {
      const model = await tx.productModel.findFirst({
        where: { id: input.modelId, deletedAt: null },
      });
      if (!model) throw AppError.badRequest("Model does not exist");
    }
    await assertIds(tx, "logo", input.logoIds);
    await assertIds(tx, "font", input.fontIds);
    await assertColorsExist(tx, input.colorIds);

    const data = {
      modelId: input.modelId,
      tools: input.tools as unknown as Prisma.InputJsonValue,
      limits: input.limits as unknown as Prisma.InputJsonValue,
    };
    await tx.customizationConfig.upsert({
      where: { productId },
      create: { productId, ...data },
      update: data,
    });

    await tx.productLogo.deleteMany({ where: { productId } });
    await tx.productLogo.createMany({
      data: input.logoIds.map((logoId, i) => ({ productId, logoId, sortOrder: i })),
    });
    await tx.productFont.deleteMany({ where: { productId } });
    await tx.productFont.createMany({
      data: input.fontIds.map((fontId, i) => ({ productId, fontId, sortOrder: i })),
    });
    await tx.productColor.deleteMany({ where: { productId } });
    await tx.productColor.createMany({
      data: input.colorIds.map((colorId, i) => ({ productId, colorId, sortOrder: i })),
    });
    await touch(tx, productId);
    await audit(
      req,
      "customization.update",
      "Product",
      productId,
      input as unknown as Prisma.InputJsonValue,
      tx,
    );
  });
  return getDraft(productId);
}

/* Zones --------------------------------------------------------------------------------------- */

export async function createZone(req: Request, productId: string, input: ZoneInput) {
  await assertProduct(productId);
  const zone = await prisma.$transaction(async (tx) => {
    await assertColorsExist(tx, input.colorIds);
    assertDefaultInColors(input);
    const z = await tx.productZone.create({
      data: {
        productId,
        key: input.key,
        label: input.label,
        meshNames: input.meshNames,
        defaultColorId: input.defaultColorId ?? null,
        sortOrder: input.sortOrder,
        colors: { create: input.colorIds.map((colorId, i) => ({ colorId, sortOrder: i })) },
      },
      include: { colors: true },
    });
    await touch(tx, productId);
    await audit(req, "zone.create", "ProductZone", z.id, { productId, key: z.key }, tx);
    return z;
  });
  return toZoneDto(zone);
}

export async function updateZone(
  req: Request,
  productId: string,
  zoneId: string,
  input: ZoneInput,
) {
  await assertZone(productId, zoneId);
  const zone = await prisma.$transaction(async (tx) => {
    await assertColorsExist(tx, input.colorIds);
    assertDefaultInColors(input);
    await tx.zoneColor.deleteMany({ where: { zoneId } });
    const z = await tx.productZone.update({
      where: { id: zoneId },
      data: {
        key: input.key,
        label: input.label,
        meshNames: input.meshNames,
        defaultColorId: input.defaultColorId ?? null,
        sortOrder: input.sortOrder,
        colors: { create: input.colorIds.map((colorId, i) => ({ colorId, sortOrder: i })) },
      },
      include: { colors: true },
    });
    await touch(tx, productId);
    await audit(req, "zone.update", "ProductZone", zoneId, { productId, key: z.key }, tx);
    return z;
  });
  return toZoneDto(zone);
}

export async function deleteZone(req: Request, productId: string, zoneId: string) {
  await assertZone(productId, zoneId);
  await prisma.$transaction(async (tx) => {
    await tx.productZone.delete({ where: { id: zoneId } });
    await touch(tx, productId);
    await audit(req, "zone.delete", "ProductZone", zoneId, { productId }, tx);
  });
}

/* Placement regions --------------------------------------------------------------------------- */

const regionData = (input: RegionInput) => ({
  key: input.key,
  label: input.label,
  meshName: input.meshName,
  uMin: input.uvMin[0],
  vMin: input.uvMin[1],
  uMax: input.uvMax[0],
  vMax: input.uvMax[1],
  allowedTypes: input.allowedTypes,
  maxElements: input.maxElements,
  sortOrder: input.sortOrder,
  anchors: input.anchors.map((a) => ({ ...a, widthCm: a.widthCm ?? null })),
});

export async function createRegion(req: Request, productId: string, input: RegionInput) {
  await assertProduct(productId);
  const r = await prisma.$transaction(async (tx) => {
    const r = await tx.placementRegion.create({ data: { productId, ...regionData(input) } });
    await touch(tx, productId);
    await audit(req, "region.create", "PlacementRegion", r.id, { productId, key: r.key }, tx);
    return r;
  });
  return toRegionDto(r);
}

export async function updateRegion(
  req: Request,
  productId: string,
  regionId: string,
  input: RegionInput,
) {
  await assertRegion(productId, regionId);
  const r = await prisma.$transaction(async (tx) => {
    const r = await tx.placementRegion.update({ where: { id: regionId }, data: regionData(input) });
    await touch(tx, productId);
    await audit(req, "region.update", "PlacementRegion", regionId, { productId, key: r.key }, tx);
    return r;
  });
  return toRegionDto(r);
}

export async function deleteRegion(req: Request, productId: string, regionId: string) {
  await assertRegion(productId, regionId);
  await prisma.$transaction(async (tx) => {
    await tx.placementRegion.delete({ where: { id: regionId } });
    await touch(tx, productId);
    await audit(req, "region.delete", "PlacementRegion", regionId, { productId }, tx);
  });
}

/* Publishing ---------------------------------------------------------------------------------- */

export async function check(productId: string): Promise<PublishCheck & { upToDate: boolean }> {
  const p = await loadDraft(productId);
  const { configuration, errors, warnings } = buildFromDraft(p);
  const latest = p.releases[0];
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    upToDate: !!latest && snapshotsEqual(configuration, latest.snapshot),
  };
}

/**
 * Publishes the current draft as a new immutable ConfigurationRelease. The storefront/editor
 * pick it up on their next request (the public endpoint is ETag-revalidated, not cached).
 */
export async function publish(req: Request, productId: string): Promise<ProductConfiguration> {
  return prisma.$transaction((tx) => publishInTx(tx, req, productId), { timeout: 15_000 });
}

/**
 * The publish step on a caller's transaction, so "go live" can release the configuration and
 * publish the product atomically. Throws 422 when the draft has errors, 409 when unchanged.
 */
export async function publishInTx(
  tx: Db,
  req: Request,
  productId: string,
): Promise<ProductConfiguration> {
  // Serialise concurrent publishes of the same product.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${productId}))`;
  const p = await tx.product.findFirst({
    where: { id: productId, deletedAt: null },
    include: { ...draftInclude, releases: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!p) throw AppError.notFound("Product");
  const { configuration, errors, warnings } = buildFromDraft(p);
  if (errors.length)
    throw AppError.unprocessable("Configuration cannot be published", { errors, warnings });
  const latest = p.releases[0];
  if (latest && snapshotsEqual(configuration, latest.snapshot))
    throw AppError.conflict(`No changes since version ${latest.version}`);

  const version = (latest?.version ?? 0) + 1;
  const publishedAt = new Date();
  const snapshot: ProductConfiguration = {
    ...configuration,
    version,
    publishedAt: publishedAt.toISOString(),
  };
  await tx.configurationRelease.create({
    data: {
      productId,
      version,
      publishedAt,
      snapshot: snapshot as unknown as Prisma.InputJsonValue,
      publishedById: req.user?.id ?? null,
    },
  });
  await audit(req, "customization.publish", "Product", productId, { version, warnings }, tx);
  return resolveAssetUrls(snapshot);
}

/**
 * Re-publishes products that are already live so library changes (a new or edited logo, etc.)
 * reach the storefront without a manual publish. Products never published are left alone, and
 * a product whose draft cannot be published is reported instead of failing the caller.
 */
export async function republishLive(req: Request, productIds: string[]): Promise<RepublishResult> {
  const result: RepublishResult = { published: [], skipped: [] };
  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(productIds)] }, deletedAt: null, releases: { some: {} } },
    select: { id: true, name: true },
  });
  for (const p of products) {
    try {
      await publish(req, p.id);
      result.published.push(p.name);
    } catch (err) {
      if (err instanceof AppError && err.status === 409) continue; // nothing changed
      const reason =
        err instanceof AppError
          ? ((err.details as { errors?: string[] } | undefined)?.errors?.[0] ?? err.message)
          : "Unexpected error";
      result.skipped.push({ product: p.name, reason });
    }
  }
  return result;
}

/* Templates ----------------------------------------------------------------------------------- */

/**
 * Copies one product's draft customisation (model, tools, limits, zones, placement regions,
 * logo/font/colour assignments) onto another, on the caller's transaction. Used when a new
 * product is created "like" an existing one, so the 3D setup is not rebuilt by hand.
 */
export async function copyCustomizationInTx(tx: Db, fromProductId: string, toProductId: string) {
  const src = await tx.product.findFirst({
    where: { id: fromProductId, deletedAt: null },
    include: {
      customization: true,
      zones: { include: { colors: true } },
      regions: true,
      logos: true,
      fonts: true,
      colors: true,
    },
  });
  if (!src) throw AppError.badRequest("Template product does not exist");
  const data = {
    modelId: src.customization?.modelId ?? null,
    tools: readTools(src.customization?.tools) as unknown as Prisma.InputJsonValue,
    limits: readLimits(src.customization?.limits) as unknown as Prisma.InputJsonValue,
  };
  await tx.customizationConfig.upsert({
    where: { productId: toProductId },
    create: { productId: toProductId, ...data },
    update: data,
  });
  for (const z of src.zones)
    await tx.productZone.create({
      data: {
        productId: toProductId,
        key: z.key,
        label: z.label,
        meshNames: z.meshNames,
        defaultColorId: z.defaultColorId,
        sortOrder: z.sortOrder,
        colors: { create: z.colors.map((c) => ({ colorId: c.colorId, sortOrder: c.sortOrder })) },
      },
    });
  await tx.placementRegion.createMany({
    data: src.regions.map(({ id: _id, productId: _p, createdAt: _c, updatedAt: _u, ...r }) => ({
      ...r,
      anchors: readAnchors(r.anchors),
      productId: toProductId,
    })),
  });
  const productId = toProductId;
  await tx.productLogo.createMany({
    data: src.logos.map(({ logoId, sortOrder }) => ({ productId, logoId, sortOrder })),
  });
  await tx.productFont.createMany({
    data: src.fonts.map(({ fontId, sortOrder }) => ({ productId, fontId, sortOrder })),
  });
  await tx.productColor.createMany({
    data: src.colors.map(({ colorId, sortOrder }) => ({ productId, colorId, sortOrder })),
  });
}

/* Helpers ------------------------------------------------------------------------------------- */

async function touch(tx: Db, productId: string) {
  await tx.customizationConfig.upsert({
    where: { productId },
    create: { productId, tools: {}, limits: {} },
    update: { updatedAt: new Date() },
  });
}

function assertDefaultInColors(input: ZoneInput) {
  if (input.defaultColorId && !input.colorIds.includes(input.defaultColorId))
    throw AppError.badRequest("Default colour must be one of the zone's colours");
}

async function assertIds(tx: Db, kind: "logo" | "font", ids: string[]) {
  if (!ids.length) return;
  const count =
    kind === "logo"
      ? await tx.logo.count({ where: { id: { in: ids }, deletedAt: null } })
      : await tx.font.count({ where: { id: { in: ids }, deletedAt: null } });
  if (count !== new Set(ids).size) throw AppError.badRequest(`One or more ${kind}s do not exist`);
}

async function assertProduct(productId: string) {
  const p = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    select: { id: true },
  });
  if (!p) throw AppError.notFound("Product");
}

async function assertZone(productId: string, zoneId: string) {
  const z = await prisma.productZone.findFirst({ where: { id: zoneId, productId } });
  if (!z) throw AppError.notFound("Zone");
}

async function assertRegion(productId: string, regionId: string) {
  const r = await prisma.placementRegion.findFirst({ where: { id: regionId, productId } });
  if (!r) throw AppError.notFound("Placement region");
}
