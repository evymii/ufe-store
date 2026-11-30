import type { Request, Response } from "express";
import { customizationInputSchema, regionInputSchema, zoneInputSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./customization.service";

const pid = (req: Request) => idParam(req, "productId");

export const getDraft = async (req: Request, res: Response) =>
  ok(res, await service.getDraft(pid(req)));
export const updateDraft = async (req: Request, res: Response) =>
  ok(res, await service.updateDraft(req, pid(req), parse(customizationInputSchema, req.body)));
export const check = async (req: Request, res: Response) => ok(res, await service.check(pid(req)));
export const publish = async (req: Request, res: Response) =>
  created(res, await service.publish(req, pid(req)));

export const createZone = async (req: Request, res: Response) =>
  created(res, await service.createZone(req, pid(req), parse(zoneInputSchema, req.body)));
export const updateZone = async (req: Request, res: Response) =>
  ok(
    res,
    await service.updateZone(
      req,
      pid(req),
      idParam(req, "zoneId"),
      parse(zoneInputSchema, req.body),
    ),
  );
export const deleteZone = async (req: Request, res: Response) => {
  await service.deleteZone(req, pid(req), idParam(req, "zoneId"));
  noContent(res);
};

export const createRegion = async (req: Request, res: Response) =>
  created(res, await service.createRegion(req, pid(req), parse(regionInputSchema, req.body)));
export const updateRegion = async (req: Request, res: Response) =>
  ok(
    res,
    await service.updateRegion(
      req,
      pid(req),
      idParam(req, "regionId"),
      parse(regionInputSchema, req.body),
    ),
  );
export const deleteRegion = async (req: Request, res: Response) => {
  await service.deleteRegion(req, pid(req), idParam(req, "regionId"));
  noContent(res);
};
