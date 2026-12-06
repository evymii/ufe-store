import type { Request, Response } from "express";
import { storeSettingsInputSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { ok } from "../../utils/http";
import * as service from "./settings.service";

export const get = async (_req: Request, res: Response) => ok(res, await service.get());
export const update = async (req: Request, res: Response) =>
  ok(res, await service.update(req, parse(storeSettingsInputSchema, req.body)));
