#!/usr/bin/env node
/**
 * Starts Next.js on the first free port in a range (default 3000–3005).
 *
 *   node scripts/next-on-free-port.mjs dev     # next dev
 *   node scripts/next-on-free-port.mjs start   # next start
 *
 * Env:
 *   PORT              use exactly this port (no search)
 *   PORT_RANGE        e.g. "3000-3005" (default)
 *
 * The chosen port is written to `.dev-port` so tooling (Playwright) can find the server.
 * The API's CORS_ORIGINS must allow every port in the range.
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2] === "start" ? "start" : "dev";
const [from, to] = (process.env.PORT_RANGE ?? "3000-3005").split("-").map(Number);

/** A port is free only if it can be bound on both the IPv6 (dual-stack) and IPv4 wildcard. */
function canBind(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", (err) => resolve(err.code === "EAFNOSUPPORT")); // no IPv6 → ignore
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen({ port, host, exclusive: true });
  });
}
const isFree = async (port) => (await canBind(port, "::")) && (await canBind(port, "0.0.0.0"));

async function choosePort() {
  if (process.env.PORT) return Number(process.env.PORT);
  for (let port = from; port <= to; port++) {
    if (await isFree(port)) return port;
    console.log(`  port ${port} is in use, trying ${port + 1}…`);
  }
  console.error(`No free port between ${from} and ${to}. Free one up or set PORT=<port>.`);
  process.exit(1);
}

const port = await choosePort();
const portFile = path.join(root, ".dev-port");
writeFileSync(portFile, String(port));
console.log(`▶ Starting Next.js (${mode}) on http://localhost:${port}`);

const nextBin = path.join(
  root,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "next.cmd" : "next",
);
const child = spawn(nextBin, [mode, "--port", String(port)], { cwd: root, stdio: "inherit" });

// Only remove the port file if it is still ours (another instance may have written it since).
const cleanup = () => {
  try {
    if (readFileSync(portFile, "utf8").trim() === String(port)) rmSync(portFile, { force: true });
  } catch {
    /* already gone */
  }
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => {
  cleanup();
  process.exit(code ?? (signal ? 1 : 0));
});
