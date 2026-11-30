import { readFileSync } from "node:fs";
import path from "node:path";
import request from "supertest";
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

/** Unique suffix so repeated runs never collide on unique columns. */
export const RUN = Date.now().toString(36);
