import type { Request, Response } from "express";
import { colorInputSchema, patchSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./colors.service";

export const list = async (_req: Request, res: Response) => ok(res, await service.list());
export const create = async (req: Request, res: Response) =>
  created(res, await service.create(req, parse(colorInputSchema, req.body)));
export const update = async (req: Request, res: Response) =>
  ok(res, await service.update(req, idParam(req), parse(patchSchema(colorInputSchema), req.body)));
export const remove = async (req: Request, res: Response) => {
  await service.remove(req, idParam(req));
  noContent(res);
};
