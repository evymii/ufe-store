import type { Request } from "express";
import { Prisma } from "@prisma/client";
import {
  HOME_CONTENT_DEFAULTS,
  HOME_SECTION_KEYS,
  homeSectionSchemas,
  resolveSiteImages,
  siteImageAssetIds,
  type AdminHomeContentDto,
  type AdminHomeSectionDto,
  type HomeContentDto,
  type HomeSectionData,
  type HomeSectionDto,
  type HomeSectionKey,
  type SiteImageDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { parse } from "../../middleware/validate";
import { audit } from "../audit/audit.service";
import { assetUrl, storeAsset } from "../assets/asset.service";

type Db = Prisma.TransactionClient | typeof prisma;
type ImageAsset = Omit<SiteImageDto, "alt" | "assetId" | "stock">;

/** URL and size of every uploaded image asset among `ids`. */
async function loadImageAssets(db: Db, ids: string[]): Promise<Map<string, ImageAsset>> {
  if (ids.length === 0) return new Map();
  const rows = await db.asset.findMany({ where: { id: { in: ids }, kind: "IMAGE" } });
  return new Map(
    rows.map((a) => [a.id, { url: assetUrl(a), width: a.width ?? 0, height: a.height ?? 0 }]),
  );
}

interface Stored<K extends HomeSectionKey> {
  data: HomeSectionData<K>;
  custom: boolean;
  updatedAt: Date | null;
}

/**
 * Every section's stored content, or its default when it has none. A stored section that no longer
 * passes its schema (an older shape) falls back to the default rather than breaking the page.
 */
async function loadAll(db: Db) {
  const rows = await db.siteSection.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const out = {} as { [K in HomeSectionKey]: Stored<K> };
  for (const key of HOME_SECTION_KEYS) {
    const row = byKey.get(key);
    const parsed = row ? homeSectionSchemas[key].safeParse(row.content) : null;
    if (row && !parsed?.success)
      console.error(`Site content: stored "${key}" is invalid; showing the default`);
    (out as Record<string, Stored<HomeSectionKey>>)[key] = parsed?.success
      ? { data: parsed.data, custom: true, updatedAt: row!.updatedAt }
      : { data: HOME_CONTENT_DEFAULTS[key], custom: false, updatedAt: null };
  }
  return out;
}

/** Resolves image references; a section whose upload has gone missing shows its default. */
function resolveSection<K extends HomeSectionKey>(
  key: K,
  data: HomeSectionData<K>,
  assets: Map<string, ImageAsset>,
): HomeSectionDto<K> {
  const resolved = resolveSiteImages(data, (id) => assets.get(id) ?? null);
  if (resolved) return resolved as HomeSectionDto<K>;
  console.error(`Site content: "${key}" refers to a missing image; showing the default`);
  return resolveSiteImages(HOME_CONTENT_DEFAULTS[key], () => null) as HomeSectionDto<K>;
}

async function resolveAll(db: Db) {
  const all = await loadAll(db);
  const assets = await loadImageAssets(
    db,
    HOME_SECTION_KEYS.flatMap((k) => siteImageAssetIds(all[k].data)),
  );
  return { all, assets };
}

/** Home content as the storefront renders it. */
export async function getHome(): Promise<HomeContentDto> {
  const { all, assets } = await resolveAll(prisma);
  return Object.fromEntries(
    HOME_SECTION_KEYS.map((k) => [k, resolveSection(k, all[k].data, assets)]),
  ) as HomeContentDto;
}

function adminSection<K extends HomeSectionKey>(
  key: K,
  s: Stored<K>,
  assets: Map<string, ImageAsset>,
): AdminHomeSectionDto<K> {
  return {
    key,
    content: resolveSection(key, s.data, assets),
    custom: s.custom,
    updatedAt: s.updatedAt?.toISOString() ?? null,
  };
}

/** Home content for Admin › Content, with which sections differ from the default. */
export async function getHomeAdmin(): Promise<AdminHomeContentDto> {
  const { all, assets } = await resolveAll(prisma);
  return Object.fromEntries(
    HOME_SECTION_KEYS.map((k) => [k, adminSection(k, all[k], assets)]),
  ) as AdminHomeContentDto;
}

export function sectionKey(raw: string): HomeSectionKey {
  if (!(HOME_SECTION_KEYS as string[]).includes(raw)) throw AppError.notFound("Section");
  return raw as HomeSectionKey;
}

/**
 * Replaces a section's content (idempotent). Every uploaded image it refers to must exist and be
 * an image; text and list sizes are checked by the section's shared schema.
 */
export async function updateSection(
  req: Request,
  key: HomeSectionKey,
  body: unknown,
): Promise<AdminHomeSectionDto> {
  const data = parse(homeSectionSchemas[key], body) as HomeSectionData<typeof key>;
  const ids = siteImageAssetIds(data);
  return prisma.$transaction(async (tx) => {
    const assets = await loadImageAssets(tx, ids);
    const missing = ids.filter((id) => !assets.has(id));
    if (missing.length)
      throw AppError.unprocessable("Some images no longer exist; upload them again", missing);
    const row = await tx.siteSection.upsert({
      where: { key },
      create: { key, content: data as Prisma.InputJsonValue },
      update: { content: data as Prisma.InputJsonValue },
    });
    await audit(req, "content.update", "SiteSection", key, { images: ids.length }, tx);
    return adminSection(key, { data, custom: true, updatedAt: row.updatedAt }, assets);
  });
}

/** Puts a section back to its built-in default (idempotent). */
export async function resetSection(
  req: Request,
  key: HomeSectionKey,
): Promise<AdminHomeSectionDto> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.siteSection.deleteMany({ where: { key } });
    if (count) await audit(req, "content.reset", "SiteSection", key, undefined, tx);
  });
  return adminSection(
    key,
    { data: HOME_CONTENT_DEFAULTS[key], custom: false, updatedAt: null },
    new Map(),
  );
}

/**
 * Stores an uploaded photo for use in a section. Not attached to anything until a section that
 * refers to it is saved; the asset is kept either way (storage is content-addressed).
 */
export async function uploadImage(req: Request, file: Express.Multer.File): Promise<SiteImageDto> {
  const asset = await storeAsset({
    kind: "IMAGE",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  await audit(req, "content.image_upload", "Asset", asset.id);
  return {
    url: assetUrl(asset),
    width: asset.width ?? 0,
    height: asset.height ?? 0,
    alt: "",
    assetId: asset.id,
    stock: null,
  };
}
