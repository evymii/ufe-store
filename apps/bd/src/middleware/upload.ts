import multer from "multer";
import type { RequestHandler } from "express";
import { MAX_MODEL_UPLOAD_BYTES, type AssetKind } from "@ums/shared";
import { AppError } from "../utils/errors";

/**
 * Upload policies per asset kind. Files are kept in memory, then validated by content
 * (magic bytes / parsing) in the asset service before being written to storage.
 * Only admin routes mount these middlewares — customers have no upload endpoints.
 */
export const UPLOAD_POLICIES: Record<
  AssetKind,
  { maxBytes: number; extensions: string[]; mimeTypes: string[] }
> = {
  MODEL: {
    // Raw exports can be large (colourways, PNG textures); they are optimised before storage.
    maxBytes: MAX_MODEL_UPLOAD_BYTES,
    extensions: [".glb"],
    mimeTypes: ["model/gltf-binary", "application/octet-stream"],
  },
  LOGO: {
    maxBytes: 2 * 1024 * 1024,
    extensions: [".svg", ".png"],
    mimeTypes: ["image/svg+xml", "image/png"],
  },
  FONT: {
    maxBytes: 2 * 1024 * 1024,
    extensions: [".woff2", ".woff", ".ttf", ".otf"],
    mimeTypes: [
      "font/woff2",
      "font/woff",
      "font/ttf",
      "font/otf",
      "font/sfnt",
      "application/font-woff",
      "application/font-woff2",
      "application/x-font-ttf",
      "application/x-font-otf",
      "application/vnd.ms-opentype",
      "application/octet-stream",
    ],
  },
  IMAGE: {
    maxBytes: 5 * 1024 * 1024,
    extensions: [".png", ".jpg", ".jpeg", ".webp"],
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
  },
};

export function singleUpload(kind: AssetKind, field = "file"): RequestHandler {
  const policy = UPLOAD_POLICIES[kind];
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: policy.maxBytes, files: 1, fields: 20 },
    fileFilter: (_req, file, cb) => {
      const dot = file.originalname.lastIndexOf(".");
      const ext = dot >= 0 ? file.originalname.slice(dot).toLowerCase() : "";
      if (!policy.extensions.includes(ext)) {
        return cb(
          AppError.badRequest(`Unsupported file type. Allowed: ${policy.extensions.join(", ")}`),
        );
      }
      cb(null, true);
    },
  }).single(field);

  return (req, res, next) =>
    upload(req, res, (err?: unknown) => {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE")
        return next(
          new AppError(
            413,
            "VALIDATION_ERROR",
            `File is too large (max ${policy.maxBytes / (1024 * 1024)} MB)`,
          ),
        );
      if (err instanceof multer.MulterError && err.code === "LIMIT_UNEXPECTED_FILE")
        return next(AppError.badRequest(`Send exactly one file in the "${field}" field`));
      next(err);
    });
}
