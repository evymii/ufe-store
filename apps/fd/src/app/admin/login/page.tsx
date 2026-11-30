import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminLoginPage } from "@/features/admin/admin-login-page";

export const metadata: Metadata = { title: "Sign in" };

export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <AdminLoginPage />
    </Suspense>
  );
}
