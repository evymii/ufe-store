import type { Request, Response } from "express";
import { z } from "zod";
import { logoUpdateSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, ok } from "../../utils/http";
import { formBool, idParam, requireFile } from "../../utils/form";
import * as service from "./logos.service";

const createFields = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  tintable: formBool.optional(),
});

export const list = async (_req: Request, res: Response) => ok(res, await service.list());
export const get = async (req: Request, res: Response) => ok(res, await service.get(idParam(req)));
export const create = async (req: Request, res: Response) =>
  created(res, await service.create(req, requireFile(req.file), parse(createFields, req.body)));
export const replaceFile = async (req: Request, res: Response) =>
  ok(res, await service.replaceFile(req, idParam(req), requireFile(req.file)));
export const update = async (req: Request, res: Response) =>
  ok(res, await service.update(req, idParam(req), parse(logoUpdateSchema, req.body)));
export const remove = async (req: Request, res: Response) =>
  ok(res, { autoPublish: await service.remove(req, idParam(req)) });
