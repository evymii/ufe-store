import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { corsOrigins, env } from "./config/env";
import { logger } from "./config/logger";
import { loadUser } from "./middleware/auth";
import { apiLimiter } from "./middleware/rate-limit";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { apiRouter } from "./routes";
import { storageRoot } from "./storage/storage";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  if (env.NODE_ENV !== "test")
    app.use(
      pinoHttp({
        logger,
        autoLogging: { ignore: (req) => req.url?.startsWith("/assets") ?? false },
      }),
    );

  // Content-addressed, immutable public assets (models, logos, fonts, images).
  // In production these are served by the object store / CDN instead.
  app.use(
    "/assets",
    (_req, res, next) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      next();
    },
    express.static(storageRoot, {
      immutable: true,
      maxAge: "365d",
      index: false,
      dotfiles: "deny",
      fallthrough: false,
    }),
  );

  app.use(
    "/api",
    // Content-Disposition carries the file name of downloads (CSV export) to the web app.
    cors({ origin: corsOrigins, credentials: true, exposedHeaders: ["Content-Disposition"] }),
    express.json({ limit: "512kb" }),
    cookieParser(),
    apiLimiter,
    loadUser,
    apiRouter,
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
