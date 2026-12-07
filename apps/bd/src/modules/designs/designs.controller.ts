import type { Request, Response } from "express";
import { designSaveSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./designs.service";

const uid = (req: Request) => req.user!.id;

export const list = async (req: Request, res: Response) =>
  ok(res, await service.listMine(uid(req)));
export const get = async (req: Request, res: Response) =>
  ok(res, await service.getMine(uid(req), idParam(req)));
export const create = async (req: Request, res: Response) => {
  const body = parse(designSaveSchema, req.body);
  created(res, await service.create(uid(req), body));
};
export const update = async (req: Request, res: Response) => {
  const body = parse(designSaveSchema, req.body);
  ok(res, await service.update(uid(req), idParam(req), body));
};
export const remove = async (req: Request, res: Response) => {
  await service.remove(uid(req), idParam(req));
  noContent(res);
};

/** Public: approved designs. */
export const gallery = async (_req: Request, res: Response) => ok(res, await service.listGallery());
export const galleryDesign = async (req: Request, res: Response) =>
  ok(res, await service.getPublic(idParam(req)));

/* Admin › Designs */
export const reviewList = async (req: Request, res: Response) =>
  ok(res, await service.listForReview(req.query.sharing));
export const approve = async (req: Request, res: Response) => {
  await service.approve(req, idParam(req));
  noContent(res);
};
export const reject = async (req: Request, res: Response) => {
  await service.reject(req, idParam(req));
  noContent(res);
};
