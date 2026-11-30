import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import type { Role } from "@ums/shared";
import { env, isProd } from "../../config/env";

export const SESSION_COOKIE = "ums_session";

interface SessionPayload {
  sub: string;
  role: Role;
}

export function signSessionToken(payload: SessionPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: `${env.JWT_TTL_DAYS}d`,
    issuer: "ums-api",
  });
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"], issuer: "ums-api" });
    if (typeof decoded === "string" || typeof decoded.sub !== "string") return null;
    return { sub: decoded.sub, role: decoded.role as Role };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
  maxAge: env.JWT_TTL_DAYS * 24 * 60 * 60 * 1000,
});
