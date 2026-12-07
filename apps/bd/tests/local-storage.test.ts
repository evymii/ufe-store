import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { LocalDiskStorage } from "../src/storage/storage";

describe("LocalDiskStorage housekeeping", () => {
  let dir = "";
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("lists stored files by key prefix and deletes by key", async () => {
    dir = await mkdtemp(path.join(tmpdir(), "ums-store-"));
    const store = new LocalDiskStorage(dir, "http://assets.test");
    await store.put("models/ab/one.glb", Buffer.from("12345"));
    await store.put("logos/cd/two.png", Buffer.from("12"));

    const all = [];
    for await (const f of store.list()) all.push([f.key, f.bytes]);
    expect(all.sort()).toEqual([
      ["logos/cd/two.png", 2],
      ["models/ab/one.glb", 5],
    ]);
    const models = [];
    for await (const f of store.list("models/")) models.push(f.key);
    expect(models).toEqual(["models/ab/one.glb"]);

    await store.delete("models/ab/one.glb");
    expect(await store.exists("models/ab/one.glb")).toBe(false);
    await expect(store.delete("../escape")).rejects.toThrow("Invalid storage key");
  });

  it("lists nothing for a store that has no files yet", async () => {
    const store = new LocalDiskStorage(path.join(dir, "missing"), "");
    const found = [];
    for await (const f of store.list()) found.push(f);
    expect(found).toEqual([]);
  });
});
