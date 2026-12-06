import { describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { app, createUser, RUN } from "./helpers";

/** Payment (bank transfer) and pickup details shown to buyers on their order page. */
describe("store settings", () => {
  const input = {
    bankName: "Хаан банк",
    bankAccountName: `UFE Store ${RUN}`,
    bankAccountNumber: "5000 1234 56",
    pickupLocation: "СЭЗИС, C байр, 3 давхар",
    pickupHours: "Даваа–Баасан 10:00–18:00",
    contactPhone: "7732-1010",
    paymentNote: "Гүйлгээний утгад захиалгын дугаараа бичнэ үү.",
  };

  it("is public to read, admin-only and audited to change, and idempotent", async () => {
    const publicBefore = await request(app).get("/api/store/settings").expect(200);
    expect(Object.keys(publicBefore.body.data)).toEqual(
      expect.arrayContaining(["bankAccountNumber", "pickupLocation", "updatedAt"]),
    );

    const customer = await createUser();
    await customer.agent.put("/api/admin/settings").send(input).expect(403);
    await request(app).put("/api/admin/settings").send(input).expect(401);

    const admin = await createUser("ADMIN");
    const bad = await admin.agent
      .put("/api/admin/settings")
      .send({ ...input, bankAccountNumber: "<script>" });
    expect(bad.status).toBe(400);

    const saved = await admin.agent.put("/api/admin/settings").send(input).expect(200);
    expect(saved.body.data).toMatchObject(input);
    await admin.agent.put("/api/admin/settings").send(input).expect(200);
    expect(await prisma.storeSettings.count()).toBe(1);

    const publicAfter = await request(app).get("/api/store/settings").expect(200);
    expect(publicAfter.body.data).toMatchObject(input);

    const logs = await prisma.auditLog.count({
      where: { action: "settings.update", actorId: admin.id },
    });
    expect(logs).toBe(2);
  });
});
