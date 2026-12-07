import type { Category } from "@prisma/client";
import type { Request } from "express";
import type { CategoryDto, CategoryInput, StoreCategoryDto } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";

export const toCategoryDto = (c: Category): CategoryDto => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  description: c.description,
  sortOrder: c.sortOrder,
  status: c.status,
});

export async function listPublic(): Promise<StoreCategoryDto[]> {
  const rows = await prisma.category.findMany({
    where: { status: "PUBLISHED", deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { products: { where: { status: "PUBLISHED", deletedAt: null } } } },
    },
  });
  return rows.map((c) => ({ ...toCategoryDto(c), productCount: c._count.products }));
}

export async function listAdmin() {
  const rows = await prisma.category.findMany({
    where: { deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: { deletedAt: null } } } } },
  });
  return rows.map((c) => ({ ...toCategoryDto(c), productCount: c._count.products }));
}

export async function create(req: Request, input: CategoryInput) {
  const row = await prisma.category.create({ data: input });
  await audit(req, "category.create", "Category", row.id, { name: row.name });
  return toCategoryDto(row);
}

export async function update(req: Request, id: string, input: Partial<CategoryInput>) {
  await getOrThrow(id);
  const row = await prisma.category.update({ where: { id }, data: input });
  await audit(req, "category.update", "Category", id, input);
  return toCategoryDto(row);
}

export async function remove(req: Request, id: string) {
  await getOrThrow(id);
  const inUse = await prisma.product.count({ where: { categoryId: id, deletedAt: null } });
  if (inUse) throw AppError.conflict(`Category has ${inUse} product(s); move them before deleting`);
  await prisma.category.update({
    where: { id },
    data: { deletedAt: new Date(), status: "ARCHIVED", slug: `deleted-${id}` },
  });
  await audit(req, "category.delete", "Category", id);
}

async function getOrThrow(id: string) {
  const row = await prisma.category.findFirst({ where: { id, deletedAt: null } });
  if (!row) throw AppError.notFound("Category");
  return row;
}
