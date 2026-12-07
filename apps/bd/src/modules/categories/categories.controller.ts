import type { Request, Response } from "express";
import { categoryInputSchema, patchSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./categories.service";

export const listPublic = async (_req: Request, res: Response) =>
  ok(res, await service.listPublic());
export const listAdmin = async (_req: Request, res: Response) => ok(res, await service.listAdmin());
export const create = async (req: Request, res: Response) =>
  created(res, await service.create(req, parse(categoryInputSchema, req.body)));
export const update = async (req: Request, res: Response) =>
  ok(
    res,
    await service.update(req, idParam(req), parse(patchSchema(categoryInputSchema), req.body)),
  );
export const remove = async (req: Request, res: Response) => {
  await service.remove(req, idParam(req));
  noContent(res);
};
