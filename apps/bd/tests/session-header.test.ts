import { describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { syncStaffAccount } from "../src/modules/auth/staff-account";
import { app, RUN } from "./helpers";

/**
 * The web app may be on another site than the API (Vercel and Render), where the session cookie
 * is not sent: sign-in also returns the token, which works as `Authorization: Bearer`.
 */
describe("session token in a header", () => {
  it("signs in, then reads the session and admin routes with the token alone", async () => {
    const username = `staff-${RUN}`;
    const email = `staff-${RUN}@test.dev`;
    expect(await syncStaffAccount({ username, password: "9876", email })).toBe("created");

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ username, password: "9876" })
      .expect(200);
    const token = res.body.data.token as string;
    expect(token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(res.body.data).toMatchObject({ email, role: "SUPER_ADMIN" });

    // No cookie jar: only the header.
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(me.body.data).toMatchObject({ email });
    await request(app)
      .get("/api/admin/settings")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    await request(app).get("/api/admin/settings").expect(401);
    await request(app)
      .get("/api/admin/settings")
      .set("Authorization", "Bearer not-a-token")
      .expect(401);
  });
});

describe("staff account from ADMIN_USERNAME / ADMIN_PASSWORD", () => {
  it("is created once, follows changed credentials, and is skipped when unset", async () => {
    const email = `owner-${RUN}@test.dev`;
    expect(await syncStaffAccount({ username: `owner-${RUN}`, password: "first", email })).toBe(
      "created",
    );
    expect(await syncStaffAccount({ username: `owner-${RUN}`, password: "first", email })).toBe(
      "unchanged",
    );
    expect(await syncStaffAccount({ username: `manager-${RUN}`, password: "9876", email })).toBe(
      "updated",
    );
    await request(app)
      .post("/api/auth/admin/login")
      .send({ username: `owner-${RUN}`, password: "first" })
      .expect(401);
    await request(app)
      .post("/api/auth/admin/login")
      .send({ username: `manager-${RUN}`, password: "9876" })
      .expect(200);
    expect(await syncStaffAccount({ username: undefined, password: "x", email })).toBe("skipped");
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });
});
