import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  config: vi.fn(),
  uploads: [] as { options: Record<string, unknown>; body: Buffer }[],
  resource: vi.fn(),
  resources: vi.fn(),
  deleteResources: vi.fn(),
}));

vi.mock("cloudinary", () => ({
  v2: {
    config: sdk.config,
    uploader: {
      upload_stream: (options: Record<string, unknown>, cb: (e?: Error) => void) => ({
        end: (body: Buffer) => {
          sdk.uploads.push({ options, body });
          cb();
        },
      }),
    },
    api: {
      resource: sdk.resource,
      resources: sdk.resources,
      delete_resources: sdk.deleteResources,
    },
  },
}));

const { CloudinaryStorage } = await import("../src/storage/cloudinary-storage");

const URL = "cloudinary://123456:s3cr3t@demo-cloud";
const store = () => new CloudinaryStorage(URL, "ufestore", 10 * 1024 * 1024);

describe("CloudinaryStorage", () => {
  beforeEach(() => {
    sdk.uploads.length = 0;
    sdk.resource.mockReset();
    sdk.config.mockClear();
  });

  it("configures the SDK from CLOUDINARY_URL", () => {
    store();
    expect(sdk.config).toHaveBeenCalledWith({
      cloud_name: "demo-cloud",
      api_key: "123456",
      api_secret: "s3cr3t",
      secure: true,
    });
  });

  it("derives delivery URLs from the storage key alone", () => {
    const s = store();
    expect(s.publicUrl("logos/da/abc.png")).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/ufestore/logos/da/abc.png",
    );
    // Models and fonts are raw files: exact bytes, extension kept in the public id.
    expect(s.publicUrl("models/99/def.glb")).toBe(
      "https://res.cloudinary.com/demo-cloud/raw/upload/ufestore/models/99/def.glb",
    );
    expect(s.publicUrl("fonts/0a/ghi.woff2")).toBe(
      "https://res.cloudinary.com/demo-cloud/raw/upload/ufestore/fonts/0a/ghi.woff2",
    );
  });

  it("delivers product photos with automatic format and quality, logos untouched", () => {
    const s = store();
    expect(s.publicUrl("images/ab/photo.jpg")).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/ufestore/images/ab/photo",
    );
    // Print files rasterise logos at full fidelity: no transformation.
    expect(s.publicUrl("logos/da/abc.png")).not.toContain("q_auto");
  });

  it("lists stored files as storage keys across image and raw resources, and deletes by key", async () => {
    sdk.resources.mockImplementation(async (o: { resource_type: string; next_cursor?: string }) =>
      o.resource_type === "image"
        ? {
            resources: [
              {
                public_id: "ufestore/logos/da/abc",
                format: "png",
                bytes: 10,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          }
        : o.next_cursor
          ? {
              resources: [
                {
                  public_id: "ufestore/fonts/0a/ghi.woff2",
                  bytes: 30,
                  created_at: "2026-11-03T00:00:00Z",
                },
              ],
            }
          : {
              resources: [
                {
                  public_id: "ufestore/models/99/def.glb",
                  bytes: 20,
                  created_at: "2026-11-02T00:00:00Z",
                },
              ],
              next_cursor: "page-2",
            },
    );
    const keys = [];
    for await (const o of store().list()) keys.push([o.key, o.bytes]);
    expect(keys).toEqual([
      ["logos/da/abc.png", 10],
      ["models/99/def.glb", 20],
      ["fonts/0a/ghi.woff2", 30],
    ]);

    await store().delete("logos/da/abc.png");
    expect(sdk.deleteResources).toHaveBeenCalledWith(["ufestore/logos/da/abc"], {
      resource_type: "image",
    });
  });

  it("uploads under the key, never overwriting", async () => {
    const body = Buffer.from("glb");
    await store().put("models/99/def.glb", body);
    expect(sdk.uploads).toHaveLength(1);
    expect(sdk.uploads[0]!.options).toMatchObject({
      resource_type: "raw",
      folder: "ufestore/models/99",
      public_id: "def.glb",
      overwrite: false,
    });
    expect(sdk.uploads[0]!.body).toBe(body);

    await store().put("logos/da/abc.png", body);
    expect(sdk.uploads[1]!.options).toMatchObject({
      resource_type: "image",
      folder: "ufestore/logos/da",
      public_id: "abc",
    });
  });

  it("refuses files above the plan's per-file limit with a readable error", async () => {
    const small = new CloudinaryStorage(URL, "ufestore", 1024);
    await expect(small.put("models/99/def.glb", Buffer.alloc(2048))).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("at most 0.0 MB") as unknown,
    });
    expect(sdk.uploads).toHaveLength(0);
  });

  it("reports existence via the Admin API, treating 404 as missing", async () => {
    sdk.resource.mockResolvedValueOnce({});
    await expect(store().exists("logos/da/abc.png")).resolves.toBe(true);
    expect(sdk.resource).toHaveBeenCalledWith("ufestore/logos/da/abc", { resource_type: "image" });

    sdk.resource.mockRejectedValueOnce({ error: { http_code: 404 } });
    await expect(store().exists("models/99/def.glb")).resolves.toBe(false);

    sdk.resource.mockRejectedValueOnce({ error: { http_code: 500 } });
    await expect(store().exists("models/99/def.glb")).rejects.toBeTruthy();
  });
});
