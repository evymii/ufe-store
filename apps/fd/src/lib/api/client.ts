import type { ApiErrorBody, ApiErrorCode, PageMeta } from "@ums/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Flattens validation details into readable lines. */
  get detailLines(): string[] {
    const d = this.details as unknown;
    if (Array.isArray(d))
      return d.map((x) =>
        typeof x === "string" ? x : x?.path ? `${x.path}: ${x.message}` : String(x?.message ?? x),
      );
    if (d && typeof d === "object" && Array.isArray((d as { errors?: unknown }).errors))
      return (d as { errors: string[] }).errors;
    return [];
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  method?: Method;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions["query"]) {
  const url = new URL(API_URL.replace(/\/$/, "") + path);
  if (query)
    for (const [k, v] of Object.entries(query))
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  return url.toString();
}

async function raw<T>(
  path: string,
  opts: RequestOptions = {},
): Promise<{ data: T; meta?: PageMeta }> {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      credentials: "include",
      headers:
        opts.body !== undefined && !isForm ? { "Content-Type": "application/json" } : undefined,
      body:
        opts.body === undefined
          ? undefined
          : isForm
            ? (opts.body as FormData)
            : JSON.stringify(opts.body),
      signal: opts.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(
      0,
      "INTERNAL",
      "Cannot reach the server. Check your connection and try again.",
    );
  }
  if (res.status === 204) return { data: undefined as T };
  const json = (await res.json().catch(() => null)) as
    ({ data: T; meta?: PageMeta } & Partial<ApiErrorBody>) | null;
  if (!res.ok || !json) {
    const e = json?.error;
    throw new ApiError(
      res.status,
      e?.code ?? "INTERNAL",
      e?.message ?? `Request failed (${res.status})`,
      e?.details,
    );
  }
  return json;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions["query"], signal?: AbortSignal) =>
    raw<T>(path, { query, signal }).then((r) => r.data),
  page: <T>(path: string, query?: RequestOptions["query"], signal?: AbortSignal) =>
    raw<T[]>(path, { query, signal }) as Promise<{ data: T[]; meta: PageMeta }>,
  post: <T>(path: string, body?: unknown) =>
    raw<T>(path, { method: "POST", body }).then((r) => r.data),
  put: <T>(path: string, body?: unknown) =>
    raw<T>(path, { method: "PUT", body }).then((r) => r.data),
  patch: <T>(path: string, body?: unknown) =>
    raw<T>(path, { method: "PATCH", body }).then((r) => r.data),
  delete: (path: string) => raw<void>(path, { method: "DELETE" }).then(() => undefined),
};
