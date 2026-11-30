import type { Request, Response } from "express";
import { adminLoginSchema, loginSchema, registerSchema } from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, ok, noContent } from "../../utils/http";
import * as service from "./auth.service";
import { SESSION_COOKIE, sessionCookieOptions, signSessionToken } from "./auth.tokens";

function startSession(
  res: Response,
  user: { id: string; role: Parameters<typeof signSessionToken>[0]["role"] },
) {
  res.cookie(
    SESSION_COOKIE,
    signSessionToken({ sub: user.id, role: user.role }),
    sessionCookieOptions(),
  );
}

export async function register(req: Request, res: Response) {
  const user = await service.register(parse(registerSchema, req.body));
  startSession(res, user);
  created(res, user);
}

export async function login(req: Request, res: Response) {
  const user = await service.login(parse(loginSchema, req.body));
  startSession(res, user);
  ok(res, user);
}

export async function adminLogin(req: Request, res: Response) {
  const user = await service.adminLogin(parse(adminLoginSchema, req.body));
  startSession(res, user);
  ok(res, user);
}

export function logout(_req: Request, res: Response) {
  const { maxAge: _maxAge, ...opts } = sessionCookieOptions();
  res.clearCookie(SESSION_COOKIE, opts);
  noContent(res);
}

/** Returns the current user, or `null` when signed out (not an error for this endpoint). */
export function me(req: Request, res: Response) {
  ok(res, req.user ? service.toUserDto(req.user) : null);
}
