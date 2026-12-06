/**
 * Uploads every file in the local storage folder (STORAGE_DIR) to Cloudinary under the same key,
 * skipping files already there. Safe to re-run. Keys are unchanged, so no database update is
 * needed: once CLOUDINARY_URL is set the API serves the Cloudinary copies.
 *
 *   pnpm --filter @ums/backend storage:push
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env";
import { storageRoot } from "../src/storage/storage";
import { CloudinaryStorage } from "../src/storage/cloudinary-storage";

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile() && !entry.name.startsWith(".")) yield full;
  }
}

async function main() {
  if (!env.CLOUDINARY_URL) {
    console.error("CLOUDINARY_URL is not set in apps/bd/.env");
    process.exit(1);
  }
  const cloud = new CloudinaryStorage(
    env.CLOUDINARY_URL,
    env.CLOUDINARY_FOLDER,
    env.CLOUDINARY_MAX_BYTES,
  );
  const counts = { uploaded: 0, present: 0, failed: 0 };
  for await (const file of walk(storageRoot)) {
    const key = path.relative(storageRoot, file).split(path.sep).join("/");
    try {
      if (await cloud.exists(key)) {
        counts.present++;
        continue;
      }
      await cloud.put(key, await readFile(file));
      counts.uploaded++;
      console.log(`↑ ${key}`);
    } catch (error) {
      counts.failed++;
      console.error(`✗ ${key}: ${(error as Error).message}`);
    }
  }
  console.log(
    `Done: ${counts.uploaded} uploaded, ${counts.present} already there, ${counts.failed} failed.`,
  );
  if (counts.failed) process.exit(1);
}

void main();
