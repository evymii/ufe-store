import { describe, expect, it } from "vitest";
import request from "supertest";
import { app, createUser } from "./helpers";

describe("auth", () => {
  it("registers, reads the session, and logs out", async () => {
    const agent = request.agent(app);
    const email = `new${Date.now()}@test.dev`;
    const reg = await agent
      .post("/api/auth/register")
      .send({ email, password: "Password1234", name: "New" });
    expect(reg.status).toBe(201);
    expect(reg.headers["set-cookie"]?.[0]).toMatch(/ums_session=.*HttpOnly/i);
    expect(reg.body.data).toMatchObject({ email, role: "CUSTOMER" });
    expect(reg.body.data.passwordHash).toBeUndefined();

    expect((await agent.get("/api/auth/me")).body.data.email).toBe(email);
    await agent.post("/api/auth/logout").expect(204);
    const after = await agent.get("/api/auth/me");
    expect(after.status).toBe(200);
    expect(after.body.data).toBeNull();
  });

  it("rejects duplicate email, weak passwords and wrong credentials", async () => {
    const email = `dup${Date.now()}@test.dev`;
    await request(app)
      .post("/api/auth/register")
      .send({ email, password: "Password1234", name: "A" })
      .expect(201);
    await request(app)
      .post("/api/auth/register")
      .send({ email, password: "Password1234", name: "A" })
      .expect(409);
    const weak = await request(app)
      .post("/api/auth/register")
      .send({ email: "w@test.dev", password: "short", name: "A" });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe("VALIDATION_ERROR");
    await request(app)
      .post("/api/auth/login")
      .send({ email, password: "WrongPassword1" })
      .expect(401);
  });

  it("ignores tampered session tokens", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", "ums_session=eyJhbGciOiJIUzI1NiJ9.e30.bad");
    expect(res.body.data).toBeNull();
    await request(app)
      .get("/api/designs")
      .set("Cookie", "ums_session=eyJhbGciOiJIUzI1NiJ9.e30.bad")
      .expect(401);
  });

  it("enforces admin role on admin routes", async () => {
    await request(app).get("/api/admin/dashboard").expect(401);
    const customer = await createUser("CUSTOMER");
    await customer.agent.get("/api/admin/dashboard").expect(403);
    await customer.agent.post("/api/admin/colors").send({ name: "X", hex: "#000000" }).expect(403);
    const admin = await createUser("ADMIN");
    await admin.agent.get("/api/admin/dashboard").expect(200);
  });
});
