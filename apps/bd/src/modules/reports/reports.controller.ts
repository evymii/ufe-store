import type { Request, Response } from "express";
import { reportQuerySchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { ok } from "../../utils/http";
import * as service from "./reports.service";

export const sales = async (req: Request, res: Response) =>
  ok(res, await service.salesReport(parse(reportQuerySchema, req.query).days));

/** A file download, not the JSON envelope. */
export const ordersCsv = async (req: Request, res: Response) => {
  const { days } = parse(reportQuerySchema, req.query);
  const stamp = new Date().toISOString().slice(0, 10);
  res
    .type("text/csv; charset=utf-8")
    .attachment(`orders-${days ? `${days}d` : "all"}-${stamp}.csv`)
    .send(await service.ordersCsv(days));
};
