import { HomePage } from "@/features/products/home-page";

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return <HomePage />;
}
