"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

/**
 * Minimal stale-while-revalidate data hook — the app's "instant + background"
 * data layer:
 *   1. cached data (localStorage) is applied synchronously after mount, so a
 *      returning user sees their real numbers immediately;
 *   2. the fresh data is fetched in the background and swaps in when ready;
 *   3. revalidates when the tab becomes visible again (15 s throttle);
 *   4. `refresh()` is called after mutations (transfer, avatar, …) so every
 *      update is reflected immediately.
 */

const PREFIX = "sv_admin_cache:";

function readCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, data: unknown) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(data));
  } catch {
    /* quota / private mode — ignore */
  }
}

/** Drop every cached API response (used on sign-in/sign-out). */
export function clearAuthCache() {
  try {
    const drop: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) drop.push(k);
    }
    drop.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function useApi<T>(key: string, path: string, opts?: { enabled?: boolean }) {
  const enabled = opts?.enabled !== false;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(enabled);
  const lastRun = useRef(0);

  const run = useCallback(async () => {
    if (!enabled) return;
    try {
      const fresh = await api<T>(path);
      setData(fresh);
      writeCache(key, fresh);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError) setError(err);
    } finally {
      setLoading(false);
    }
  }, [key, path, enabled]);

  /* Mount: apply the cached value instantly, then revalidate in background. */
  useEffect(() => {
    if (!enabled) return;
    const cached = readCache<T>(key);
    if (cached) setData(cached);
    lastRun.current = Date.now();
    void run();
  }, [key, path, enabled, run]);

  /* Revalidate when the user comes back to the tab (max once per 15 s). */
  useEffect(() => {
    if (!enabled) return;
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastRun.current >= 15000) {
        lastRun.current = now;
        void run();
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled, run]);

  return { data, error, loading, refresh: run, setData };
}
