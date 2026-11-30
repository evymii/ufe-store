import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against running dev servers (API + web). Start them with `pnpm dev` from the
 * repo root (and seed the database) before `pnpm --filter @ums/frontend test:e2e`.
 * WebGL runs on SwiftShader in headless Chromium.
 */
// The dev launcher writes the port it picked (3000–3005) to .dev-port.
const portFile = path.join(__dirname, ".dev-port");
const BASE_URL =
  process.env.E2E_BASE_URL ??
  `http://localhost:${existsSync(portFile) ? readFileSync(portFile, "utf8").trim() : "3000"}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile/ },
  ],
});
