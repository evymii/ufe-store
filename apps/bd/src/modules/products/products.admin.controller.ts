import type { Request, Response } from "express";
import { z } from "zod";
import {
  paginationQuerySchema,
  patchSchema,
  productCreateSchema,
  productInputSchema,
  productStatusSchema,
  publishStatusSchema,
  variantInputSchema,
} from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok, paginated } from "../../utils/http";
import { idParam, requireFile } from "../../utils/form";
import * as service from "./products.admin.service";

const listQuery = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: publishStatusSchema.optional(),
});

export const list = async (req: Request, res: Response) => {
  const q = parse(listQuery, req.query);
  const { rows, total } = await service.list(q);
  paginated(res, rows, { page: q.page, pageSize: q.pageSize, total });
};
export const get = async (req: Request, res: Response) => ok(res, await service.get(idParam(req)));
export const create = async (req: Request, res: Response) =>
  created(res, await service.create(req, parse(productCreateSchema, req.body)));
export const update = async (req: Request, res: Response) =>
  ok(
    res,
    await service.update(req, idParam(req), parse(patchSchema(productInputSchema), req.body)),
  );
export const setStatus = async (req: Request, res: Response) =>
  ok(res, await service.setStatus(req, idParam(req), parse(productStatusSchema, req.body).status));
export const readiness = async (req: Request, res: Response) =>
  ok(res, await service.readiness(idParam(req)));
export const goLive = async (req: Request, res: Response) =>
  ok(res, await service.goLive(req, idParam(req)));
export const remove = async (req: Request, res: Response) => {
  await service.remove(req, idParam(req));
  noContent(res);
};

export const createVariant = async (req: Request, res: Response) =>
  created(res, await service.createVariant(req, idParam(req), parse(variantInputSchema, req.body)));
export const updateVariant = async (req: Request, res: Response) =>
  ok(
    res,
    await service.updateVariant(
      req,
      idParam(req),
      idParam(req, "variantId"),
      parse(patchSchema(variantInputSchema), req.body),
    ),
  );
export const deleteVariant = async (req: Request, res: Response) => {
  await service.deleteVariant(req, idParam(req), idParam(req, "variantId"));
  noContent(res);
};

const imageFields = z.object({ alt: z.string().trim().max(200).default("") });
export const addImage = async (req: Request, res: Response) =>
  created(
    res,
    await service.addImage(
      req,
      idParam(req),
      requireFile(req.file),
      parse(imageFields, req.body).alt,
    ),
  );
export const deleteImage = async (req: Request, res: Response) => {
  await service.deleteImage(req, idParam(req), idParam(req, "imageId"));
  noContent(res);
};
