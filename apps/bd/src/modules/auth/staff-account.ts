import bcrypt from "bcrypt";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { hashPassword } from "./auth.service";

/**
 * Keeps the staff account in line with ADMIN_USERNAME / ADMIN_PASSWORD: created when missing,
 * updated when either changed. Does nothing unless both are set.
 */
export async function syncStaffAccount(
  credentials: { username?: string; password?: string; email: string } = {
    username: env.ADMIN_USERNAME,
    password: env.ADMIN_PASSWORD,
    email: env.ADMIN_EMAIL,
  },
): Promise<"created" | "updated" | "unchanged" | "skipped"> {
  const { username, password, email } = credentials;
  if (!username || !password) return "skipped";
  const current = await prisma.user.findUnique({ where: { email } });
  if (!current) {
    await prisma.user.create({
      data: {
        email,
        username,
        name: "Store Admin",
        role: "SUPER_ADMIN",
        passwordHash: await hashPassword(password),
      },
    });
    return "created";
  }
  const samePassword = await bcrypt.compare(password, current.passwordHash);
  if (current.username === username && samePassword && current.deletedAt === null)
    return "unchanged";
  await prisma.user.update({
    where: { id: current.id },
    data: {
      username,
      deletedAt: null,
      ...(samePassword ? {} : { passwordHash: await hashPassword(password) }),
    },
  });
  return "updated";
}
