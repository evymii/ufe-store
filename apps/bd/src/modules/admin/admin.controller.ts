import type { Request, Response } from "express";
import { z } from "zod";
import { paginationQuerySchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { ok, paginated } from "../../utils/http";
import * as service from "./admin.service";

export const dashboard = async (_req: Request, res: Response) => ok(res, await service.dashboard());

const auditQuery = paginationQuerySchema.extend({ entityType: z.string().max(40).optional() });
export const auditLogs = async (req: Request, res: Response) => {
  const q = parse(auditQuery, req.query);
  const { rows, total } = await service.auditLogs(q.page, q.pageSize, q.entityType);
  paginated(res, rows, { page: q.page, pageSize: q.pageSize, total });
};

const customerQuery = paginationQuerySchema.extend({ q: z.string().trim().max(100).optional() });
export const customers = async (req: Request, res: Response) => {
  const q = parse(customerQuery, req.query);
  const { rows, total } = await service.customers(q.page, q.pageSize, q.q);
  paginated(res, rows, { page: q.page, pageSize: q.pageSize, total });
};
