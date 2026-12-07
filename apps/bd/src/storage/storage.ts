import { mkdir, writeFile, access, readFile, readdir, stat, rm } from "node:fs/promises";
import path from "node:path";
import { archiveDriver, env, storageDriver } from "../config/env";
import { CloudinaryStorage } from "./cloudinary-storage";
import { S3Storage } from "./s3-storage";

/**
 * Object storage abstraction. Public files (web models, logos, fonts, images): Cloudinary
 * (`cloudinary-storage.ts`) when CLOUDINARY_URL is set, otherwise the local disk (tests, offline
 * development). Private model masters: `archive` below. Keys are the same for both, so
 * `pnpm storage:push` can move local files up without touching the database.
 */
export interface StoredObject {
  key: string;
  bytes: number;
  modifiedAt: Date;
}

/** A private store: files go in and out through the API only (model masters). */
export interface PrivateStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  /** Every stored file whose key starts with `prefix` (for housekeeping, not request paths). */
  list(prefix?: string): AsyncIterable<StoredObject>;
  delete(key: string): Promise<void>;
}

/** A public store: every file also has a URL browsers load directly. */
export interface StorageDriver extends PrivateStorage {
  publicUrl(key: string): string;
  /** Largest file the store accepts (the hosting plan's limit), when it has one. */
  readonly maxBytes?: number;
}

export class LocalDiskStorage implements StorageDriver {
  constructor(
    private readonly root: string,
    private readonly baseUrl: string,
  ) {}

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep))
      throw new Error("Invalid storage key");
    return full;
  }

  async put(key: string, body: Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }

  async get(key: string) {
    return readFile(this.resolve(key));
  }

  async exists(key: string) {
    try {
      await access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }

  async *list(prefix = ""): AsyncIterable<StoredObject> {
    const root = path.resolve(this.root);
    async function* walk(dir: string): AsyncGenerator<StoredObject> {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return; // nothing stored yet
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* walk(full);
        else if (entry.isFile() && !entry.name.startsWith(".")) {
          const key = path.relative(root, full).split(path.sep).join("/");
          if (!key.startsWith(prefix)) continue;
          const info = await stat(full);
          yield { key, bytes: info.size, modifiedAt: info.mtime };
        }
      }
    }
    yield* walk(root);
  }

  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }

  publicUrl(key: string) {
    return `${this.baseUrl.replace(/\/$/, "")}/${key}`;
  }
}

export const storageRoot = path.resolve(process.cwd(), env.STORAGE_DIR);
export const diskStorage = new LocalDiskStorage(storageRoot, env.ASSET_BASE_URL);
export const storage: StorageDriver =
  storageDriver === "cloudinary"
    ? new CloudinaryStorage(env.CLOUDINARY_URL!, env.CLOUDINARY_FOLDER, env.CLOUDINARY_MAX_BYTES)
    : diskStorage;

/**
 * Private archive for lossless model masters: the R2 / S3 bucket when configured, a local folder
 * outside the public asset root in development, or null when masters are not kept (production
 * without a bucket).
 */
export const archiveRoot = path.resolve(process.cwd(), env.ARCHIVE_DIR);
export const archive: PrivateStorage | null =
  archiveDriver === "none"
    ? null
    : archiveDriver === "s3"
      ? new S3Storage({
          endpoint: env.ARCHIVE_S3_ENDPOINT!,
          bucket: env.ARCHIVE_S3_BUCKET!,
          region: env.ARCHIVE_S3_REGION,
          accessKeyId: env.ARCHIVE_S3_ACCESS_KEY_ID!,
          secretAccessKey: env.ARCHIVE_S3_SECRET_ACCESS_KEY!,
        })
      : new LocalDiskStorage(archiveRoot, "");
