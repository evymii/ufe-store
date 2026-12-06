import { z } from "zod";

/**
 * Environment configuration, validated once at startup. The process exits with a readable
 * message if anything is missing or malformed.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Port to listen on; hosts that assign one (Render) set PORT instead. */
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Comma-separated list of allowed browser origins (the web app picks a free port 3000–3005). */
  CORS_ORIGINS: z
    .string()
    .default([3000, 3001, 3002, 3003, 3004, 3005].map((p) => `http://localhost:${p}`).join(",")),
  /** Public base URL under which stored assets are served. */
  ASSET_BASE_URL: z.string().url().default("http://localhost:4000/assets"),
  /** Local directory for the disk storage driver. */
  STORAGE_DIR: z.string().default("storage"),
  /**
   * Where uploaded files live. Unset → Cloudinary when CLOUDINARY_URL is configured (outside
   * tests), else the local disk.
   */
  STORAGE_DRIVER: z.enum(["local", "cloudinary"]).optional(),
  /** Cloudinary credentials, `cloudinary://<api_key>:<api_secret>@<cloud_name>` (secret). */
  CLOUDINARY_URL: z
    .string()
    .regex(/^cloudinary:\/\/[^:]+:[^@]+@[\w-]+$/, "must look like cloudinary://key:secret@cloud")
    .optional(),
  /** Root folder for this store's files in the Cloudinary account. */
  CLOUDINARY_FOLDER: z
    .string()
    .regex(/^[\w-]+$/)
    .default("ufestore"),
  /** Largest file Cloudinary accepts on the account's plan (Free: 10 MB per file). */
  CLOUDINARY_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * 1024 * 1024),
  /**
   * Private archive for lossless model masters: an S3-compatible bucket (Cloudflare R2:
   * endpoint `https://<account_id>.r2.cloudflarestorage.com`, region `auto`). All four values or
   * none; without them masters are kept on the local disk under ARCHIVE_DIR.
   */
  ARCHIVE_S3_ENDPOINT: z.string().url().optional(),
  ARCHIVE_S3_BUCKET: z.string().min(3).optional(),
  ARCHIVE_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  ARCHIVE_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  ARCHIVE_S3_REGION: z.string().default("auto"),
  /** Local directory for model masters when no archive bucket is configured (never served). */
  ARCHIVE_DIR: z.string().default("storage-archive"),
  /**
   * The staff sign-in for /admin. Set both and the account follows them on every start, so
   * changing them here (and restarting) changes the credentials.
   */
  ADMIN_USERNAME: z.string().trim().toLowerCase().min(1).max(80).optional(),
  ADMIN_PASSWORD: z.string().min(1).max(128).optional(),
  ADMIN_EMAIL: z.string().email().default("admin@university.test"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Env = z.infer<typeof envSchema>;

const ARCHIVE_S3_KEYS = [
  "ARCHIVE_S3_ENDPOINT",
  "ARCHIVE_S3_BUCKET",
  "ARCHIVE_S3_ACCESS_KEY_ID",
  "ARCHIVE_S3_SECRET_ACCESS_KEY",
] as const;

function loadEnv(): Env {
  const parsed = envSchema
    .superRefine((e, ctx) => {
      const set = ARCHIVE_S3_KEYS.filter((k) => e[k]);
      if (set.length && set.length < ARCHIVE_S3_KEYS.length)
        ctx.addIssue({
          code: "custom",
          path: [ARCHIVE_S3_KEYS.find((k) => !e[k])!],
          message: `set all of ${ARCHIVE_S3_KEYS.join(", ")} or none`,
        });
    })
    .safeParse({ ...process.env, API_PORT: process.env.API_PORT ?? process.env.PORT });
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    console.error(`Invalid environment configuration:\n${lines.join("\n")}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === "production";
export const storageDriver =
  env.STORAGE_DRIVER ?? (env.CLOUDINARY_URL && env.NODE_ENV !== "test" ? "cloudinary" : "local");
/**
 * Lossless model masters: the S3-compatible bucket when configured; otherwise the local disk in
 * development and none in production (a host's disk does not survive redeploys, so the admin
 * keeps the original files instead).
 */
export const archiveDriver: "s3" | "local" | "none" =
  env.ARCHIVE_S3_BUCKET && env.NODE_ENV !== "test" ? "s3" : isProd ? "none" : "local";
export const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
