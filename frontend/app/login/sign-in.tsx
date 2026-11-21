"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { API_MODE } from "@/lib/api/http";
import { useSession } from "@/lib/app-context";
import { useAction, useQuery } from "@/lib/use-query";
import { Banner, Button, Chip, ErrorBanner, Field, SkeletonCards, StepIndicator, TextInput } from "@/components/ui";

const humanise = (value: string) => (value.charAt(0).toUpperCase() + value.slice(1)).replaceAll("_", " ");

/** Two steps: the demo access code, then a seeded persona (US-001). The server sets the session cookie. */
export function SignIn() {
  const { session, user, loading, error, refresh, setSession } = useSession();
  const router = useRouter();
  const [code, setCode] = useState("");
  const action = useAction();
  const hasAccess = !!session?.demo_access;
  const personas = useQuery(hasAccess ? "personas" : null, () => api.listPersonas());

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    const next = await action.run("code", () => api.enterDemoAccess(code));
    if (next) setSession(next);
  };
  const choose = async (personaId: string) => {
    const next = await action.run(personaId, () => api.choosePersona(personaId));
    if (!next) return;
    setSession(next);
    router.push(next.user?.onboarding_completed ? "/discover" : "/onboarding/1");
  };

  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 lg:py-12">
      <p className="text-lead font-semibold">Peers &amp; Circles</p>
      <div className="mt-4">
        <StepIndicator step={hasAccess ? 2 : 1} total={2} />
      </div>

      {error && <div className="mt-4"><ErrorBanner error={error} what="check your session" onRetry={refresh} /></div>}
      {loading && <p role="status" className="mt-6 text-muted">Loading…</p>}

      {session && !hasAccess && (
        <form onSubmit={submitCode} className="mt-4 max-w-md space-y-4" noValidate>
          <h1 className="text-h1">Welcome. Do you have the demo code?</h1>
          <p className="text-muted">This is a demonstration with made-up people. The code keeps it to invited reviewers.</p>
          <Field
            label="Demo access code"
            error={action.error?.code === "access_code_invalid" ? "That access code didn't work. Check it and try again." : undefined}
            help={API_MODE === "mock" ? "Mock data is on: the code is “demo”." : undefined}
          >
            {(p) => <TextInput {...p} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="none" required />}
          </Field>
          {action.error && action.error.code !== "access_code_invalid" && <ErrorBanner error={action.error} what="check that code" />}
          <Button type="submit" variant="primary" busy={action.pending === "code"} disabled={!code.trim()}>
            {action.pending === "code" ? "Checking…" : "Continue"}
          </Button>
        </form>
      )}

      {hasAccess && (
        <section className="mt-4" aria-labelledby="who">
          <h1 id="who" className="text-h1">Who would you like to be?</h1>
          <p className="mt-1 max-w-2xl text-muted">
            Pick one of the made-up people to see the app through their eyes. You can sign out and pick someone else at any time.
          </p>
          {user && (
            <div className="mt-4">
              <Banner tone="info" live={false} action={<Button onClick={() => router.push("/discover")}>Continue as {user.display_name}</Button>}>
                You are signed in as {user.display_name}. Choosing someone below switches persona.
              </Banner>
            </div>
          )}
          {action.error && <div className="mt-4"><ErrorBanner error={action.error} what="sign you in" /></div>}
          {personas.error && <div className="mt-4"><ErrorBanner error={personas.error} what="load the personas" onRetry={personas.reload} /></div>}
          {personas.loading && <div className="mt-4"><SkeletonCards count={4} label="Loading personas" /></div>}
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {personas.data?.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lead">{p.display_name}</h2>
                  {p.roles.filter((r) => r !== "participant").map((r) => <Chip key={r} tone="base">{humanise(r)}</Chip>)}
                </div>
                <p className="text-meta text-muted">{humanise(p.stage)}</p>
                <p className="flex-1">{p.blurb}</p>
                <Button onClick={() => choose(p.id)} busy={action.pending === p.id} disabled={!!action.pending} className="self-start">
                  Continue as {p.display_name}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
