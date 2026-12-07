import { readFileSync } from "node:fs";
import path from "node:path";
import request from "supertest";
import sharp from "sharp";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/modules/auth/auth.service";

export const app = createApp();
export const seedAsset = (...p: string[]) =>
  readFileSync(path.resolve(__dirname, "../prisma/seed-assets", ...p));

let counter = 0;
export async function createUser(role: "CUSTOMER" | "ADMIN" = "CUSTOMER") {
  const email = `user${Date.now()}${counter++}@test.dev`;
  const password = "Password1234";
  await prisma.user.create({
    data: { email, name: "Test", role, passwordHash: await hashPassword(password) },
  });
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.text}`);
  return { agent, email, id: res.body.data.id as string };
}

/**
 * Uploads a small product photo: a product needs one before it can be published (customers buy
 * from the photos).
 */
export async function addPhoto(agent: request.Agent, productId: string) {
  const png = await sharp({
    create: { width: 32, height: 40, channels: 3, background: { r: 30, g: 60, b: 170 } },
  })
    .png()
    .toBuffer();
  const res = await agent
    .post(`/api/admin/products/${productId}/images`)
    .attach("file", png, "photo.png");
  if (res.status !== 201) throw new Error(`photo upload failed: ${res.status} ${res.text}`);
}

/** Unique suffix so repeated runs never collide on unique columns. */
export const RUN = Date.now().toString(36);
