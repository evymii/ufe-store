import bcrypt from "bcrypt";
import type { AdminLoginInput, LoginInput, RegisterInput, UserDto } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";

const BCRYPT_ROUNDS = 12;
// Equalises timing between "unknown email" and "wrong password".
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("timing-equaliser", BCRYPT_ROUNDS));

export const toUserDto = (u: {
  id: string;
  email: string;
  name: string;
  role: UserDto["role"];
}): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
});

export async function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function register(input: RegisterInput): Promise<UserDto> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw AppError.conflict("An account with this email already exists");
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
    },
  });
  return toUserDto(user);
}

export async function login(input: LoginInput): Promise<UserDto> {
  const user = await prisma.user.findFirst({ where: { email: input.email, deletedAt: null } });
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) throw AppError.unauthenticated("Email or password is incorrect");
  return toUserDto(user);
}

/** Staff sign-in by username. Only admin roles may use it; the message never says which part failed. */
export async function adminLogin(input: AdminLoginInput): Promise<UserDto> {
  const user = await prisma.user.findFirst({
    where: { username: input.username, deletedAt: null, role: { in: ["ADMIN", "SUPER_ADMIN"] } },
  });
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) throw AppError.unauthenticated("Username or password is incorrect");
  return toUserDto(user);
}
