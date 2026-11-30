import type { Request, Response } from "express";
import {
  adminOrderListQuerySchema,
  checkoutInputSchema,
  orderLookupSchema,
  orderStatusChangeSchema,
  quoteInputSchema,
} from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, ok, paginated } from "../../utils/http";
import { idParam } from "../../utils/form";
import * as service from "./orders.service";

export const quote = async (req: Request, res: Response) =>
  ok(res, await service.quote(parse(quoteInputSchema, req.body).items));

export const checkout = async (req: Request, res: Response) =>
  created(res, await service.checkout(req, parse(checkoutInputSchema, req.body)));

export const lookup = async (req: Request, res: Response) =>
  ok(res, await service.lookup(idParam(req, "number"), parse(orderLookupSchema, req.query).email));

export const adminList = async (req: Request, res: Response) => {
  const { data, ...meta } = await service.adminList(parse(adminOrderListQuerySchema, req.query));
  paginated(res, data, meta);
};

export const adminGet = async (req: Request, res: Response) =>
  ok(res, await service.adminGet(idParam(req)));

export const changeStatus = async (req: Request, res: Response) =>
  ok(res, await service.changeStatus(req, idParam(req), parse(orderStatusChangeSchema, req.body)));
