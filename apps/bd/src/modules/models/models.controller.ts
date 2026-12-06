import type { Request, Response } from "express";
import { z } from "zod";
import { modelUpdateSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, noContent, ok } from "../../utils/http";
import { idParam, requireFile } from "../../utils/form";
import * as service from "./models.service";

const createFields = z.object({ name: z.string().trim().min(1).max(80) });

export const list = async (_req: Request, res: Response) => ok(res, await service.list());
export const get = async (req: Request, res: Response) => ok(res, await service.get(idParam(req)));
export const create = async (req: Request, res: Response) =>
  created(
    res,
    await service.create(req, requireFile(req.file), parse(createFields, req.body).name),
  );
export const replaceFile = async (req: Request, res: Response) =>
  ok(res, await service.replaceFile(req, idParam(req), requireFile(req.file)));
/** The lossless master as a download (admin only; the archive is private). */
export const master = async (req: Request, res: Response) => {
  const { body, fileName } = await service.master(idParam(req));
  res.setHeader("Content-Type", "model/gltf-binary");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(body);
};
export const revalidate = async (req: Request, res: Response) =>
  ok(res, await service.revalidate(req, idParam(req)));
export const update = async (req: Request, res: Response) =>
  ok(res, await service.update(req, idParam(req), parse(modelUpdateSchema, req.body)));
export const remove = async (req: Request, res: Response) => {
  await service.remove(req, idParam(req));
  noContent(res);
};
