"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import { useSession, VocabProvider } from "@/lib/app-context";
import { useQuery } from "@/lib/use-query";
import { ErrorBanner } from "./ui";

/** Sends people without a persona to sign-in, then loads the tag vocabulary once. */
export function SignedIn({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { session, user, error, refresh } = useSession();
  const router = useRouter();
  const vocab = useQuery(user ? "vocabulary" : null, () => api.getVocabulary());

  const signedOut = session !== undefined && !user;
  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  const failed = error ?? vocab.error;
  if (failed) {
    return (
      <main id="main" className="mx-auto w-full max-w-xl px-4 py-12">
        <ErrorBanner error={failed} what="load the app" onRetry={error ? refresh : vocab.reload} />
      </main>
    );
  }
  if (!user || !vocab.data) {
    return fallback ?? <p role="status" className="px-4 py-12 text-center text-muted">Loading…</p>;
  }
  return <VocabProvider vocab={vocab.data}>{children}</VocabProvider>;
}
