/**
 * Finds stored files nothing in the database points to and, with --delete, removes them.
 * A dry run (the default) only lists them. Safe to re-run.
 *
 *   pnpm --filter @ums/backend storage:gc                    # list orphans in public storage
 *   pnpm --filter @ums/backend storage:gc --delete           # …and delete them
 *   pnpm --filter @ums/backend storage:gc --archive          # also check the model-master archive
 *   pnpm --filter @ums/backend storage:gc --older-than 30    # grace period in days (default 7)
 *
 * Public storage: a file is in use while an Asset row has its key, or it is one of the Home stock
 * photos (`STOCK_SITE_IMAGES`, the defaults every database shows). Asset rows are never removed
 * for files a published configuration may reference (old model versions keep theirs), so this
 * only catches files left behind without a row (aborted uploads, manual copies, reset databases).
 * Archive (opt-in): a master is in use while a model's current file points to it; masters of
 * replaced versions count as orphans, hence the explicit flag.
 */
import { STOCK_SITE_IMAGES } from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { archive, storage, type PrivateStorage } from "../src/storage/storage";

const KNOWN_PREFIXES = ["models/", "logos/", "fonts/", "images/"];
const DAY = 24 * 60 * 60 * 1000;

function option(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? "") : undefined;
}

async function sweep(label: string, store: PrivateStorage, inUse: Set<string>, opts: Options) {
  const cutoff = Date.now() - opts.olderThanDays * DAY;
  let orphans = 0;
  let bytes = 0;
  let failed = 0;
  for await (const file of store.list()) {
    if (label === "public" && !KNOWN_PREFIXES.some((p) => file.key.startsWith(p))) continue;
    if (inUse.has(file.key) || file.modifiedAt.getTime() > cutoff) continue;
    orphans++;
    bytes += file.bytes;
    const size = `${(file.bytes / 1024 / 1024).toFixed(2)} MB`;
    if (!opts.delete) {
      console.log(
        `  orphan  ${file.key}  (${size}, ${file.modifiedAt.toISOString().slice(0, 10)})`,
      );
      continue;
    }
    try {
      await store.delete(file.key);
      console.log(`  deleted ${file.key}  (${size})`);
    } catch (error) {
      failed++;
      console.error(`  failed  ${file.key}: ${(error as Error).message}`);
    }
  }
  const total = `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  console.log(
    opts.delete
      ? `${label}: ${orphans - failed} deleted (${total}), ${failed} failed.`
      : `${label}: ${orphans} orphan files (${total}). Re-run with --delete to remove them.`,
  );
}

interface Options {
  delete: boolean;
  olderThanDays: number;
}

async function main() {
  const opts: Options = {
    delete: process.argv.includes("--delete"),
    olderThanDays: Number(option("--older-than") ?? 7),
  };
  if (!Number.isFinite(opts.olderThanDays) || opts.olderThanDays < 1) {
    console.error("--older-than takes a number of days ≥ 1");
    process.exit(1);
  }

  const assets = await prisma.asset.findMany({ select: { storageKey: true } });
  // Stock photos (Home defaults) are in use even in a database with no Asset row for them.
  const stock = Object.values(STOCK_SITE_IMAGES).map((s) => s.storageKey);
  await sweep("public", storage, new Set([...assets.map((a) => a.storageKey), ...stock]), opts);

  if (process.argv.includes("--archive") && archive) {
    const masters = await prisma.productModel.findMany({
      where: { masterKey: { not: null } },
      select: { masterKey: true },
    });
    await sweep("archive", archive, new Set(masters.map((m) => m.masterKey!)), opts);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
