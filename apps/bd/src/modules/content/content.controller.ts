import type { Request, Response } from "express";
import { AppError } from "../../utils/errors";
import { created, ok } from "../../utils/http";
import * as service from "./content.service";

const key = (req: Request) => service.sectionKey(String(req.params.section));

export const home = async (_req: Request, res: Response) => ok(res, await service.getHome());
export const homeAdmin = async (_req: Request, res: Response) =>
  ok(res, await service.getHomeAdmin());
export const updateSection = async (req: Request, res: Response) =>
  ok(res, await service.updateSection(req, key(req), req.body));
export const resetSection = async (req: Request, res: Response) =>
  ok(res, await service.resetSection(req, key(req)));
export const uploadImage = async (req: Request, res: Response) => {
  if (!req.file) throw AppError.badRequest('Send the image in the "file" field');
  created(res, await service.uploadImage(req, req.file));
};
