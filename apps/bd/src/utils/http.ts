import type { Response } from "express";
import type { PageMeta } from "@ums/shared";

export function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ data });
}

export function created<T>(res: Response, data: T) {
  return ok(res, data, 201);
}

export function paginated<T>(
  res: Response,
  data: T[],
  { page, pageSize, total }: { page: number; pageSize: number; total: number },
) {
  const meta: PageMeta = {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
  return res.json({ data, meta });
}

export function noContent(res: Response) {
  return res.status(204).end();
}
