import { mkdir, writeFile, access, readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env";

/**
 * Object storage abstraction. The local-disk driver is used in development; a production
 * deployment swaps in an S3/R2/GCS driver implementing the same interface and points
 * ASSET_BASE_URL at the CDN in front of the bucket.
 */
export interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  publicUrl(key: string): string;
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

  publicUrl(key: string) {
    return `${this.baseUrl.replace(/\/$/, "")}/${key}`;
  }
}

export const storageRoot = path.resolve(process.cwd(), env.STORAGE_DIR);
export const storage: StorageDriver = new LocalDiskStorage(storageRoot, env.ASSET_BASE_URL);
