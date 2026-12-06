import type { Request, Response } from "express";
import { z } from "zod";
import { productFacetsQuerySchema, productListQuerySchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { ok, paginated } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./products.service";

export const list = async (req: Request, res: Response) => {
  const q = parse(productListQuerySchema, req.query);
  const { rows, total } = await service.list(q);
  paginated(res, rows, { page: q.page, pageSize: q.pageSize, total });
};

export const facets = async (req: Request, res: Response) =>
  ok(res, await service.facets(parse(productFacetsQuerySchema, req.query)));

export const getBySlug = async (req: Request, res: Response) =>
  ok(res, await service.getBySlug(idParam(req, "slug")));

const configQuery = z.object({ version: z.coerce.number().int().positive().optional() });

/**
 * Releases are immutable, so a specific version is cacheable forever; "latest" is revalidated
 * on every request via ETag so publishes show up immediately.
 */
export const getConfiguration = async (req: Request, res: Response) => {
  const { version } = parse(configQuery, req.query);
  const config = await service.getConfiguration(idParam(req), version);
  const etag = `"cfg-${config.productId}-v${config.version}"`;
  res.setHeader("ETag", etag);
  res.setHeader("Cache-Control", version ? "public, max-age=31536000, immutable" : "no-cache");
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  ok(res, config);
};
