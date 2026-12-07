import path from "node:path";
import { v2 as cloudinary, type UploadApiOptions } from "cloudinary";
import { AppError } from "../utils/errors";
import type { StorageDriver, StoredObject } from "./storage";

/** Extensions delivered as Cloudinary images. */
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);

/**
 * Key prefixes delivered through Cloudinary's automatic format and quality (`f_auto,q_auto`):
 * product photos, where each browser gets AVIF/WebP at a visually lossless quality while the
 * original stays stored once. Logos are excluded — print files rasterise them at full fidelity.
 */
const AUTO_OPTIMISED_PREFIXES = ["images/"];
const AUTO_TRANSFORM = "f_auto,q_auto";

interface Target {
  resourceType: "image" | "raw";
  /** Cloudinary public id: images without their extension, raw files with it. */
  publicId: string;
  /** Extension appended to image delivery URLs (the stored format). */
  ext: string;
}

/**
 * Cloudinary storage. Keys stay the content-addressed paths the app already stores
 * (`logos/da/da1c….png`), placed under one root folder, so database rows are unchanged and URLs
 * are derived from the key alone. Images are uploaded as image assets; everything else (GLB
 * models, fonts) as raw files, delivered byte-for-byte. Files are immutable: an existing public id
 * is never overwritten.
 */
export class CloudinaryStorage implements StorageDriver {
  private readonly cloudName: string;

  constructor(
    url: string,
    private readonly folder: string,
    readonly maxBytes: number,
  ) {
    const parsed = /^cloudinary:\/\/([^:]+):([^@]+)@([\w-]+)$/.exec(url);
    if (!parsed) throw new Error("CLOUDINARY_URL must look like cloudinary://key:secret@cloud");
    const [, apiKey, apiSecret, cloudName] = parsed;
    this.cloudName = cloudName!;
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  target(key: string): Target {
    const ext = path.extname(key).toLowerCase();
    const id = `${this.folder}/${key}`;
    return IMAGE_EXTENSIONS.has(ext)
      ? { resourceType: "image", publicId: id.slice(0, -ext.length), ext }
      : { resourceType: "raw", publicId: id, ext: "" };
  }

  async put(key: string, body: Buffer) {
    if (body.length > this.maxBytes) {
      const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
      throw AppError.unprocessable(
        `File is ${mb(body.length)}; the storage plan accepts at most ${mb(this.maxBytes)} per file`,
      );
    }
    const { resourceType, publicId } = this.target(key);
    const options: UploadApiOptions = {
      resource_type: resourceType,
      // `folder` + base name works in both fixed and dynamic folder accounts.
      folder: path.posix.dirname(publicId),
      public_id: path.posix.basename(publicId),
      overwrite: false,
      unique_filename: false,
      use_filename: false,
    };
    await new Promise<void>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(options, (error) =>
          error ? reject(new Error(`Cloudinary upload failed: ${error.message}`)) : resolve(),
        )
        .end(body);
    });
  }

  async get(key: string) {
    const res = await fetch(this.originalUrl(key));
    if (!res.ok) throw new Error(`Cloudinary download failed (${res.status}) for ${key}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async exists(key: string) {
    const { resourceType, publicId } = this.target(key);
    try {
      await cloudinary.api.resource(publicId, { resource_type: resourceType });
      return true;
    } catch (error) {
      const status = (error as { error?: { http_code?: number } }).error?.http_code;
      if (status === 404) return false;
      throw error;
    }
  }

  async *list(prefix = ""): AsyncIterable<StoredObject> {
    for (const resourceType of ["image", "raw"] as const) {
      let cursor: string | undefined;
      do {
        const page = (await cloudinary.api.resources({
          type: "upload",
          resource_type: resourceType,
          prefix: `${this.folder}/${prefix}`,
          max_results: 500,
          next_cursor: cursor,
        })) as {
          resources: { public_id: string; format?: string; bytes: number; created_at: string }[];
          next_cursor?: string;
        };
        for (const r of page.resources) {
          const relative = r.public_id.slice(this.folder.length + 1);
          // Image public ids drop the extension; raw ones keep it.
          const key = resourceType === "image" && r.format ? `${relative}.${r.format}` : relative;
          yield { key, bytes: r.bytes, modifiedAt: new Date(r.created_at) };
        }
        cursor = page.next_cursor;
      } while (cursor);
    }
  }

  async delete(key: string) {
    const { resourceType, publicId } = this.target(key);
    await cloudinary.api.delete_resources([publicId], { resource_type: resourceType });
  }

  /** The stored bytes, untransformed. */
  private originalUrl(key: string) {
    const { resourceType, publicId, ext } = this.target(key);
    return `https://res.cloudinary.com/${this.cloudName}/${resourceType}/upload/${publicId}${ext}`;
  }

  publicUrl(key: string) {
    const { resourceType, publicId } = this.target(key);
    const auto = resourceType === "image" && AUTO_OPTIMISED_PREFIXES.some((p) => key.startsWith(p));
    // f_auto picks the delivered format, so the URL carries no extension then.
    return auto
      ? `https://res.cloudinary.com/${this.cloudName}/image/upload/${AUTO_TRANSFORM}/${publicId}`
      : this.originalUrl(key);
  }
}
