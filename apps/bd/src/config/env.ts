import { z } from "zod";

/**
 * Environment configuration, validated once at startup. The process exits with a readable
 * message if anything is missing or malformed.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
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
  /** Flat shipping fee per order, in minor units (cents). */
  SHIPPING_FLAT_FEE: z.coerce.number().int().min(0).default(0),
  PAYMENT_SECRET_KEY: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    console.error(`Invalid environment configuration:\n${lines.join("\n")}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === "production";
export const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
