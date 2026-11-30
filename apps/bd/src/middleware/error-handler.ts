import type { ErrorRequestHandler, RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import multer from "multer";
import { AppError } from "../utils/errors";
import { logger } from "../config/logger";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.path}`));
};

/** Converts every thrown error into the `{ error: { code, message, details } }` envelope. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let appErr: AppError;

  if (err instanceof AppError) {
    appErr = err;
  } else if (err instanceof multer.MulterError) {
    appErr = AppError.badRequest(
      err.code === "LIMIT_FILE_SIZE" ? "File is too large" : `Upload error: ${err.message}`,
    );
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const target = (err.meta?.target as string[] | undefined)?.join(", ");
      appErr = AppError.conflict(`A record with this ${target ?? "value"} already exists`);
    } else if (err.code === "P2025") {
      appErr = AppError.notFound();
    } else if (err.code === "P2003") {
      appErr = AppError.conflict("This record is referenced by other data");
    } else {
      appErr = new AppError(500, "INTERNAL", "Database error");
    }
  } else if (err?.type === "entity.parse.failed") {
    appErr = AppError.badRequest("Malformed JSON body");
  } else if (err?.type === "entity.too.large") {
    appErr = new AppError(413, "VALIDATION_ERROR", "Request body is too large");
  } else {
    appErr = new AppError(500, "INTERNAL", "Something went wrong");
  }

  if (appErr.status >= 500) {
    logger.error({ err, path: req.path, method: req.method }, "Unhandled error");
  }

  res.status(appErr.status).json({
    error: { code: appErr.code, message: appErr.message, details: appErr.details },
  });
};
