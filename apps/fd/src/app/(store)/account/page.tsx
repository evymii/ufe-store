import type { Metadata } from "next";
import { AccountPage } from "@/features/auth/account-page";

export const metadata: Metadata = { title: "Your account" };

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return <AccountPage />;
}
