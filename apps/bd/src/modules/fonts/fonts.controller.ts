import type { Request, Response } from "express";
import { z } from "zod";
import { fontUpdateSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam, requireFile } from "../../utils/form";
import * as service from "./fonts.service";

const createFields = z.object({
  family: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(80),
  weight: z.coerce.number().int().min(100).max(900).default(400),
  style: z.enum(["normal", "italic"]).default("normal"),
  licenseNote: z.string().trim().max(500).optional(),
});

export const list = async (_req: Request, res: Response) => ok(res, await service.list());
export const create = async (req: Request, res: Response) =>
  created(res, await service.create(req, requireFile(req.file), parse(createFields, req.body)));
export const replaceFile = async (req: Request, res: Response) =>
  ok(res, await service.replaceFile(req, idParam(req), requireFile(req.file)));
export const update = async (req: Request, res: Response) =>
  ok(res, await service.update(req, idParam(req), parse(fontUpdateSchema, req.body)));
export const remove = async (req: Request, res: Response) => {
  await service.remove(req, idParam(req));
  noContent(res);
};
