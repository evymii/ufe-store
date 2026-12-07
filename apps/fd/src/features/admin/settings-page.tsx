"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { storeSettingsInputSchema, type StoreSettingsInput } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminApi } from "@/lib/api/endpoints";
import { ErrorState, LoadingState, PageHeader, Panel, useAdminMutation } from "./common";

const FIELDS: {
  key: keyof StoreSettingsInput;
  label: string;
  hint?: string;
  multiline?: boolean;
}[] = [
  { key: "bankName", label: "Bank", hint: "e.g. Хаан банк" },
  { key: "bankAccountName", label: "Account holder" },
  { key: "bankAccountNumber", label: "Account number" },
  {
    key: "paymentNote",
    label: "Payment note (optional)",
    hint: "Shown under the bank details, in Mongolian.",
    multiline: true,
  },
  { key: "pickupLocation", label: "Pickup location", hint: "e.g. СЭЗИС, C байр, 3 давхар" },
  { key: "pickupHours", label: "Pickup hours", hint: "e.g. Даваа–Баасан 10:00–18:00" },
  { key: "contactPhone", label: "Contact phone" },
];

/** Payment + pickup details buyers see on their order page (bank transfer reference = order no.). */
export function SettingsPage() {
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: adminApi.settings });
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <LoadingState />;
  return <SettingsForm initial={q.data} key={q.data.updatedAt ?? "new"} />;
}

function SettingsForm({ initial }: { initial: StoreSettingsInput }) {
  const [form, setForm] = useState<StoreSettingsInput>({
    bankName: initial.bankName,
    bankAccountName: initial.bankAccountName,
    bankAccountNumber: initial.bankAccountNumber,
    pickupLocation: initial.pickupLocation,
    pickupHours: initial.pickupHours,
    contactPhone: initial.contactPhone,
    paymentNote: initial.paymentNote,
  });
  const parsed = storeSettingsInputSchema.safeParse(form);
  const save = useAdminMutation((input: StoreSettingsInput) => adminApi.updateSettings(input), {
    invalidate: [["admin", "settings"], ["store-settings"]],
    success: "Settings saved",
  });
  const errorFor = (k: keyof StoreSettingsInput) =>
    parsed.success ? undefined : parsed.error.issues.find((i) => i.path[0] === k)?.message;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Payment and pickup details buyers see on their order page. Buyers transfer to this account with their order number as the reference; mark orders paid in Orders."
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed.success) save.mutate(parsed.data);
        }}
      >
        <Panel title="Payment and pickup">
          <div className="grid gap-4 md:grid-cols-2">
            {FIELDS.map((f) => (
              <div
                key={f.key}
                className={f.multiline ? "space-y-1.5 md:col-span-2" : "space-y-1.5"}
              >
                <Label htmlFor={`s-${f.key}`}>{f.label}</Label>
                {f.multiline ? (
                  <Textarea
                    id={`s-${f.key}`}
                    rows={3}
                    value={form[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                ) : (
                  <Input
                    id={`s-${f.key}`}
                    value={form[f.key]}
                    aria-invalid={!!errorFor(f.key)}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                )}
                {errorFor(f.key) ? (
                  <p className="type-body-s text-danger">{errorFor(f.key)}</p>
                ) : (
                  f.hint && <p className="type-body-s text-fg-tertiary">{f.hint}</p>
                )}
              </div>
            ))}
          </div>
          <div className="mt-6">
            <Button type="submit" disabled={!parsed.success || save.isPending}>
              Save settings
            </Button>
          </div>
        </Panel>
      </form>
    </div>
  );
}
