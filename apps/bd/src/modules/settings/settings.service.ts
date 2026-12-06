import type { Request } from "express";
import type { StoreSettings } from "@prisma/client";
import type { StoreSettingsDto, StoreSettingsInput } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { audit } from "../audit/audit.service";

const ID = "store";

const EMPTY: StoreSettingsDto = {
  bankName: "",
  bankAccountName: "",
  bankAccountNumber: "",
  pickupLocation: "",
  pickupHours: "",
  contactPhone: "",
  paymentNote: "",
  updatedAt: null,
};

const toDto = (s: StoreSettings): StoreSettingsDto => ({
  bankName: s.bankName,
  bankAccountName: s.bankAccountName,
  bankAccountNumber: s.bankAccountNumber,
  pickupLocation: s.pickupLocation,
  pickupHours: s.pickupHours,
  contactPhone: s.contactPhone,
  paymentNote: s.paymentNote,
  updatedAt: s.updatedAt.toISOString(),
});

/** The shop's payment + pickup details; empty until staff fill them in. */
export async function get(): Promise<StoreSettingsDto> {
  const row = await prisma.storeSettings.findUnique({ where: { id: ID } });
  return row ? toDto(row) : EMPTY;
}

/** Replaces the settings (idempotent: the same input twice leaves the same row). */
export async function update(req: Request, input: StoreSettingsInput): Promise<StoreSettingsDto> {
  const row = await prisma.$transaction(async (tx) => {
    const r = await tx.storeSettings.upsert({
      where: { id: ID },
      create: { id: ID, ...input },
      update: input,
    });
    await audit(req, "settings.update", "StoreSettings", ID, { fields: Object.keys(input) }, tx);
    return r;
  });
  return toDto(row);
}
