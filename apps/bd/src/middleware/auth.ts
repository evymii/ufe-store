import type { RequestHandler } from "express";
import type { Role } from "@ums/shared";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";
import { SESSION_COOKIE, verifySessionToken } from "../modules/auth/auth.tokens";

const bearer = (header: string | undefined) => /^Bearer\s+(\S+)$/i.exec(header ?? "")?.[1];

/**
 * Attaches `req.user` if a valid session is present: the session cookie (same-site setups) or an
 * `Authorization: Bearer` token (the web app on another site). Never rejects.
 */
export const loadUser: RequestHandler = async (req, _res, next) => {
  const token =
    (req.cookies?.[SESSION_COOKIE] as string | undefined) ?? bearer(req.headers.authorization);
  if (!token) return next();
  const payload = verifySessionToken(token);
  if (!payload) return next();
  const user = await prisma.user.findFirst({
    where: { id: payload.sub, deletedAt: null },
    select: { id: true, email: true, name: true, role: true },
  });
  if (user) req.user = user;
  next();
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(AppError.unauthenticated());
  next();
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthenticated());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}

export const requireAdmin = requireRole("ADMIN", "SUPER_ADMIN");
