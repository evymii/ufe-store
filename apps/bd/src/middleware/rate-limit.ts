import rateLimit, { type Options } from "express-rate-limit";
import { env } from "../config/env";

const handler: Options["handler"] = (_req, res) => {
  res
    .status(429)
    .json({ error: { code: "RATE_LIMITED", message: "Too many requests, slow down" } });
};

const skip = () => env.NODE_ENV === "test";

export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler,
  skip,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler,
  skip,
});

export const checkoutLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler,
  skip,
});
