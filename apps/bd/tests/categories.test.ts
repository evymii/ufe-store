import { describe, expect, it } from "vitest";
import request from "supertest";
import type { StoreCategoryDto } from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { app, createUser, RUN } from "./helpers";

describe("GET /api/categories", () => {
  it("counts only published, non-deleted products per category", async () => {
    const admin = await createUser("ADMIN");
    const cat = await admin.agent
      .post("/api/admin/categories")
      .send({ name: "Collection", slug: `collection-${RUN}`, status: "PUBLISHED" })
      .expect(201);
    const categoryId = cat.body.data.id as string;

    const make = async (slug: string, publish: boolean) => {
      const p = await admin.agent
        .post("/api/admin/products")
        .send({ name: slug, slug: `${slug}-${RUN}`, categoryId, basePrice: 7_000_000 })
        .expect(201);
      // Publishing rules (sizes, price) are covered elsewhere; only the status matters here.
      if (publish)
        await prisma.product.update({
          where: { id: p.body.data.id },
          data: { status: "PUBLISHED" },
        });
    };
    await make("published-tee", true);
    await make("draft-tee", false);

    const res = await request(app).get("/api/categories").expect(200);
    const row = (res.body.data as StoreCategoryDto[]).find((c) => c.id === categoryId);
    expect(row?.productCount).toBe(1);
  });
});
