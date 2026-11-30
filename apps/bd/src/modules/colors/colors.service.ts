import type { Color } from "@prisma/client";
import type { Request } from "express";
import type { ColorDto, ColorInput } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";

export const toColorDto = (c: Color): ColorDto => ({
  id: c.id,
  name: c.name,
  hex: c.hex,
  status: c.status,
});

export async function list() {
  const rows = await prisma.color.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true, zones: true, logos: true } } },
  });
  return rows.map((c) => ({
    ...toColorDto(c),
    usage: { products: c._count.products, zones: c._count.zones, logos: c._count.logos },
  }));
}

export async function create(req: Request, input: ColorInput) {
  const row = await prisma.color.create({ data: input });
  await audit(req, "color.create", "Color", row.id, { name: row.name, hex: row.hex });
  return toColorDto(row);
}

export async function update(req: Request, id: string, input: Partial<ColorInput>) {
  await getOrThrow(id);
  const row = await prisma.color.update({ where: { id }, data: input });
  await audit(req, "color.update", "Color", id, input);
  return toColorDto(row);
}

/**
 * Soft delete: published configuration snapshots and saved designs keep their copy of the
 * colour; it is only removed from draft assignments so the next publish excludes it.
 */
export async function remove(req: Request, id: string) {
  await getOrThrow(id);
  await prisma.$transaction(async (tx) => {
    await tx.productColor.deleteMany({ where: { colorId: id } });
    await tx.zoneColor.deleteMany({ where: { colorId: id } });
    await tx.logoColor.deleteMany({ where: { colorId: id } });
    await tx.productZone.updateMany({
      where: { defaultColorId: id },
      data: { defaultColorId: null },
    });
    await tx.color.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
    await audit(req, "color.delete", "Color", id, undefined, tx);
  });
}

async function getOrThrow(id: string) {
  const row = await prisma.color.findFirst({ where: { id, deletedAt: null } });
  if (!row) throw AppError.notFound("Colour");
  return row;
}
