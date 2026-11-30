import { z } from "zod";
import { AppError } from "./errors";

/** Helpers for multipart form fields, which always arrive as strings. */
export const formBool = z
  .enum(["true", "false", "on", "off", "1", "0"])
  .transform((v) => v === "true" || v === "on" || v === "1");

export const idParam = (
  req: { params: Record<string, string | string[] | undefined> },
  name = "id",
) => {
  const v = req.params[name];
  if (typeof v !== "string" || !v) throw AppError.badRequest(`Missing route parameter ${name}`);
  return v;
};

export function requireFile(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) throw AppError.badRequest("A file is required (field name: file)");
  return file;
}
