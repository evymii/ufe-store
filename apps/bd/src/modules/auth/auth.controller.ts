import type { Request, Response } from "express";
import {
  adminLoginSchema,
  loginSchema,
  registerSchema,
  type SessionDto,
  type UserDto,
} from "@ums/shared";
import { parse } from "../../middleware/validate";
import { created, ok, noContent } from "../../utils/http";
import * as service from "./auth.service";
import { SESSION_COOKIE, sessionCookieOptions, signSessionToken } from "./auth.tokens";

/** Sets the session cookie and returns the user with the same token for header-based auth. */
function startSession<U extends UserDto>(res: Response, user: U): SessionDto {
  const token = signSessionToken({ sub: user.id, role: user.role });
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  return { ...user, token };
}

export async function register(req: Request, res: Response) {
  const user = await service.register(parse(registerSchema, req.body));
  created(res, startSession(res, user));
}

export async function login(req: Request, res: Response) {
  const user = await service.login(parse(loginSchema, req.body));
  ok(res, startSession(res, user));
}

export async function adminLogin(req: Request, res: Response) {
  const user = await service.adminLogin(parse(adminLoginSchema, req.body));
  ok(res, startSession(res, user));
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
