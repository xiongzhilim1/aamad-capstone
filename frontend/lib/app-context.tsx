"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./api/client";
import type { ApiError } from "./api/http";
import type { CurrentUser, SessionState, Vocabulary } from "./api/types";
import { useQuery } from "./use-query";

interface SessionValue {
  session: SessionState | undefined;
  user: CurrentUser | null;
  loading: boolean;
  error: ApiError | undefined;
  refresh: () => void;
  setSession: (s: SessionState) => void;
}
const SessionContext = createContext<SessionValue | null>(null);

interface ToastValue {
  toast: (message: string) => void;
}
const ToastContext = createContext<ToastValue>({ toast: () => {} });

export function AppProviders({ children }: { children: ReactNode }) {
  const q = useQuery("session", () => api.getSession());
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage({ id: Date.now(), text });
    timer.current = setTimeout(() => setMessage(null), 6000);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      session: q.data, user: q.data?.user ?? null, loading: q.loading, error: q.error,
      refresh: q.reload, setSession: q.setData,
    }),
    [q.data, q.loading, q.error, q.reload, q.setData],
  );
  const toastValue = useMemo(() => ({ toast }), [toast]);

  return (
    <SessionContext.Provider value={value}>
      <ToastContext.Provider value={toastValue}>
        {children}
        {/* One polite live region for confirmations ("Request sent to Mei…"). */}
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6"
        >
          {message && (
            <div key={message.id} className="pointer-events-auto max-w-md rounded-control bg-ink px-4 py-2.5 text-body text-paper shadow-lg">
              {message.text}
            </div>
          )}
        </div>
      </ToastContext.Provider>
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs AppProviders");
  return value;
}
export const useToast = () => useContext(ToastContext).toast;

// --- vocabulary: tag lists and labels always come from GET /vocabulary ---

interface VocabValue {
  vocab: Vocabulary;
  /** Display label for any vocabulary value. */
  label: (value: string | null | undefined) => string;
}
const VocabContext = createContext<VocabValue | null>(null);

const humanise = (value: string) => (value.charAt(0).toUpperCase() + value.slice(1)).replaceAll("_", " ");

export function VocabProvider({ vocab, children }: { vocab: Vocabulary; children: ReactNode }) {
  const value = useMemo<VocabValue>(() => {
    const labels = new Map<string, string>();
    for (const group of [vocab.stages, vocab.interests, vocab.challenges, vocab.looking_for, vocab.industries,
      vocab.areas, vocab.meeting_modes, vocab.time_windows, vocab.visibility_fields]) {
      for (const item of group) labels.set(item.value, item.label);
    }
    return { vocab, label: (v) => (v ? labels.get(v) ?? humanise(v) : "") };
  }, [vocab]);
  return <VocabContext.Provider value={value}>{children}</VocabContext.Provider>;
}
export function useVocab() {
  const value = useContext(VocabContext);
  if (!value) throw new Error("useVocab needs VocabProvider");
  return value;
}
