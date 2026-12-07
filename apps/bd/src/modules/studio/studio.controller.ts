import type { Request, Response } from "express";
import { ok } from "../../utils/http";
import * as service from "./studio.service";

export const garments = async (_req: Request, res: Response) =>
  ok(res, await service.listGarments());
