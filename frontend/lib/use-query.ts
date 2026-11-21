"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, isAbort, toApiError } from "./api/http";

interface State<T> {
  key: string;
  run: string;
  data?: T;
  error?: ApiError;
}

/**
 * Load data for a screen. `key` names the request; a new key or `reload()` fetches again.
 * Pass `null` to wait. Earlier data for the same key stays visible while it refreshes.
 */
export function useQuery<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<State<T> | null>(null);
  const [tick, setTick] = useState(0);
  const latest = useRef(fetcher);
  useEffect(() => {
    latest.current = fetcher;
  });

  const run = key === null ? null : `${key}#${tick}`;
  useEffect(() => {
    if (key === null || run === null) return;
    const controller = new AbortController();
    latest.current(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ key, run, data }),
      (e) => {
        if (controller.signal.aborted || isAbort(e)) return;
        setState((prev) => ({ key, run, data: prev?.key === key ? prev.data : undefined, error: toApiError(e) }));
      },
    );
    return () => controller.abort();
  }, [key, run]);

  const current = state && state.key === key ? state : null;
  const settled = current?.run === run;
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback(
    (data: T) => setState((prev) => (prev ? { ...prev, data, error: undefined } : prev)),
    [],
  );
  return {
    data: current?.data,
    error: settled ? current?.error : undefined,
    loading: key !== null && !settled && current?.data === undefined,
    refreshing: key !== null && !settled,
    reload,
    setData,
  };
}

/** Run one write at a time; keeps the error so the form can show it without losing input. */
export function useAction() {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const run = useCallback(async <T,>(name: string, action: () => Promise<T>): Promise<T | undefined> => {
    setPending(name);
    setError(null);
    try {
      return await action();
    } catch (e) {
      if (!isAbort(e)) setError(toApiError(e));
      return undefined;
    } finally {
      setPending(null);
    }
  }, []);
  return { pending, error, run, clearError: useCallback(() => setError(null), []) };
}
