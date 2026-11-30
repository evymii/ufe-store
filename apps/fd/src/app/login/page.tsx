import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard, LoginForm } from "@/features/auth/auth-form";

export const metadata: Metadata = { title: "Sign in" };

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to save designs and manage orders.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
