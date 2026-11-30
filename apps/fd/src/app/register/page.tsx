import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard, RegisterForm } from "@/features/auth/auth-form";

export const metadata: Metadata = { title: "Create account" };

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="Save your designs and come back to them anytime."
    >
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}
