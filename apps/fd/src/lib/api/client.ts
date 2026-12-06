import type { ApiErrorBody, ApiErrorCode, PageMeta } from "@ums/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100/api";

const SESSION_KEY = "ums.session";

/**
 * The session token from sign-in, sent as `Authorization: Bearer`. The API also sets a session
 * cookie, but browsers do not send it when the store and the API are on different sites.
 */
export const sessionToken = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(SESSION_KEY)),
  set: (token: string) => window.localStorage.setItem(SESSION_KEY, token),
  clear: () => typeof window !== "undefined" && window.localStorage.removeItem(SESSION_KEY),
};

const authHeader = (): Record<string, string> => {
  const token = sessionToken.get();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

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
      headers: {
        ...authHeader(),
        ...(opts.body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
      },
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
  /**
   * A multipart upload with progress (0–1) for large files. fetch() cannot report upload
   * progress, so this one request goes through XMLHttpRequest; responses and errors match `raw`.
   */
  upload: <T>(
    method: "POST" | "PUT",
    path: string,
    body: FormData,
    onProgress?: (fraction: number) => void,
  ) =>
    new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, buildUrl(path));
      xhr.withCredentials = true;
      for (const [k, v] of Object.entries(authHeader())) xhr.setRequestHeader(k, v);
      xhr.responseType = "json";
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.upload.onload = () => onProgress?.(1);
      xhr.onload = () => {
        const json = xhr.response as ({ data: T } & Partial<ApiErrorBody>) | null;
        if (xhr.status >= 200 && xhr.status < 300 && json) return resolve(json.data);
        const e = json?.error;
        reject(
          new ApiError(
            xhr.status,
            e?.code ?? "INTERNAL",
            e?.message ?? `Request failed (${xhr.status})`,
            e?.details,
          ),
        );
      };
      xhr.onerror = () =>
        reject(
          new ApiError(
            0,
            "INTERNAL",
            "Cannot reach the server. Check your connection and try again.",
          ),
        );
      xhr.send(body);
    }),
  /** A file response (CSV export…): the body plus the server's suggested file name. */
  file: async (path: string, query?: RequestOptions["query"]) => {
    const res = await fetch(buildUrl(path, query), {
      credentials: "include",
      headers: authHeader(),
    }).catch(() => {
      throw new ApiError(
        0,
        "INTERNAL",
        "Cannot reach the server. Check your connection and try again.",
      );
    });
    if (!res.ok) {
      const e = ((await res.json().catch(() => null)) as Partial<ApiErrorBody> | null)?.error;
      throw new ApiError(
        res.status,
        e?.code ?? "INTERNAL",
        e?.message ?? `Request failed (${res.status})`,
      );
    }
    const name = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") ?? "")?.[1];
    return { blob: await res.blob(), fileName: name ?? "download" };
  },
};
