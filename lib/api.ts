"use client";

/**
 * Typed API client for the BENEFIX backend (Cloudflare Pages Functions in
 * production, the dev API server behind the next.config.ts rewrite locally).
 * All calls are same-origin /api/* with cookies, so sessions just work.
 */

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSec: number | null;

  constructor(status: number, code: string, message: string, retryAfterSec: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

type ApiOpts = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function api<T = Record<string, unknown>>(
  path: string,
  opts: ApiOpts = {}
): Promise<T> {
  /* Accept both "me" and "/api/me" style paths. */
  const clean = path.startsWith("/api") ? path.slice(4) : path;
  let res: Response;
  try {
    res = await fetch("/api" + clean, {
      method: opts.method ?? "GET",
      headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network", "Network error. Please check your connection and try again.");
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* non-JSON response */
  }

  if (!res.ok || !data || data.ok !== true) {
    const code = (data?.error as string) || (res.ok ? "bad_response" : `http_${res.status}`);
    const message = (data?.message as string) || "Something went wrong. Please try again.";
    const retry = typeof data?.retryAfterSec === "number" ? (data.retryAfterSec as number) : null;
    throw new ApiError(res.status, code, message, retry);
  }

  return data as T;
}
