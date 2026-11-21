"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { ProfileAssistant } from "@/components/profile-assistant";
import {
  Banner, Button, ConsequenceSummary, cx, ErrorBanner, Field, LinkButton, NotFoundPanel,
  StepIndicator, TagPicker, TextInput, VisibilityToggle,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { OwnProfile, S, Visibility } from "@/lib/api/types";
import { useSession, useVocab } from "@/lib/app-context";
import { toProfileUpdate } from "@/lib/profile";
import { useAction, useQuery } from "@/lib/use-query";

const TOTAL = 4;

/** One question per screen, at most four (US-023, UX-001). Leaving early never blocks anything (MN-016). */
export function Onboarding() {
  const step = Number(useParams<{ step: string }>().step);
  const profile = useQuery("me:profile", () => api.getMyProfile());

  if (!Number.isInteger(step) || step < 1 || step > TOTAL) {
    return <main id="main" className="mx-auto w-full max-w-xl px-4 py-12"><NotFoundPanel backHref="/onboarding/1" backLabel="Start from the first step" /></main>;
  }
  return (
    <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StepIndicator step={step} total={TOTAL} />
        <Link href="/discover" className="inline-flex min-h-11 items-center text-meta underline underline-offset-2">Leave setup for now</Link>
      </div>
      <div className="mt-5">
        {profile.error && <ErrorBanner error={profile.error} what="load your profile" onRetry={profile.reload} />}
        {profile.loading && <p role="status" className="text-muted">Loading…</p>}
        {profile.data && <Step key={step} step={step} profile={profile.data} onProfile={profile.setData} />}
      </div>
    </main>
  );
}

function Step({ step, profile, onProfile }: { step: number; profile: OwnProfile; onProfile: (p: OwnProfile) => void }) {
  const { vocab } = useVocab();
  const { refresh } = useSession();
  const router = useRouter();
  const action = useAction();
  const name = useId();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [stage, setStage] = useState<S["Stage"] | "">(profile.stage);
  const [lookingFor, setLookingFor] = useState<S["LookingFor"][]>(profile.looking_for ?? []);
  const [lookingVisibility, setLookingVisibility] = useState<Visibility>(profile.visibility.looking_for ?? "public");
  const [listed, setListed] = useState(false); // step 4 always opens on "Not listed" (MN-001)
  const [stageError, setStageError] = useState<string>();

  const go = (n: number) => router.push(`/onboarding/${n}`);
  const save = async (patch: Partial<S["ProfileUpdate"]>, then: () => void) => {
    const next = await action.run("save", () => api.putMyProfile(toProfileUpdate(profile, patch)));
    if (!next) return;
    onProfile(next);
    then();
  };

  const nav = (primary: string, opts: { skip?: boolean; quiet?: boolean } = {}) => (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      <Button type="submit" variant={opts.quiet ? "secondary" : "primary"} busy={action.pending !== null}>{action.pending ? "Saving…" : primary}</Button>
      {opts.skip && <Button variant="quiet" onClick={() => go(step + 1)}>Skip for now</Button>}
      {step > 1 && <LinkButton variant="quiet" href={`/onboarding/${step - 1}`}>Back</LinkButton>}
    </div>
  );
  const failed = action.error && !action.error.fields.length && <div className="mt-4"><ErrorBanner error={action.error} what="save that" /></div>;

  if (step === 1) {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (!stage) return setStageError("Choose the stage that fits you best.");
      setStageError(undefined);
      save({ display_name: displayName, stage }, () => go(2));
    };
    return (
      <form onSubmit={submit} noValidate>
        <h1 className="text-h1">What should people call you?</h1>
        <p className="mt-1 text-muted">Your name and stage are the only things we need. Everything else is optional.</p>
        <div className="mt-5 space-y-5">
          <Field label="Name" help="First name is fine." error={action.error?.fieldMessage("display_name")}>
            {(p) => <TextInput {...p} value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="given-name" required />}
          </Field>
          <fieldset aria-describedby={stageError ? `${name}-error` : undefined}>
            <legend className="font-semibold">Where are you on the journey?</legend>
            <div className="mt-2 space-y-2">
              {vocab.stages.map((s) => (
                <label key={s.value} className={cx("flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 py-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent", stage === s.value ? "border-base-1 bg-tint font-semibold" : "border-line-strong bg-surface")}>
                  <input type="radio" name={name} value={s.value} checked={stage === s.value} onChange={() => setStage(s.value as S["Stage"])} className="size-5 accent-base-1" />
                  {s.label}
                </label>
              ))}
            </div>
            {(stageError ?? action.error?.fieldMessage("stage")) && (
              <p id={`${name}-error`} className="mt-1 font-semibold text-danger">{stageError ?? action.error?.fieldMessage("stage")}</p>
            )}
          </fieldset>
        </div>
        {failed}
        {nav("Continue")}
      </form>
    );
  }

  if (step === 2) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); save({ looking_for: lookingFor, visibility: { ...profile.visibility, looking_for: lookingVisibility } }, () => go(3)); }}>
        <h1 className="text-h1">Who would you like to meet?</h1>
        <p className="mt-1 text-muted">Pick anything that fits, or skip this and come back from your profile.</p>
        <div className="mt-5">
          <TagPicker label="I'm looking for" options={vocab.looking_for} value={lookingFor} onChange={setLookingFor} max={vocab.limits.tags_max} />
          <VisibilityToggle fieldLabel="what you're looking for" value={lookingVisibility} onChange={setLookingVisibility} showHelp />
        </div>
        {failed}
        {nav("Continue", { skip: true })}
      </form>
    );
  }

  if (step === 3) {
    return (
      <>
        <h1 className="text-h1">Tell us about your business</h1>
        <p className="mt-1 text-muted">
          Write a few sentences and the assistant will suggest tags for you to check. You can also pick tags by hand, or skip this.
        </p>
        <div className="mt-5">
          <ProfileAssistant profile={profile} onSaved={(next) => { onProfile(next); go(4); }} />
        </div>
        {/* "Save these" is the step's primary action; moving on without it keeps nothing. */}
        <form onSubmit={(e) => { e.preventDefault(); go(4); }}>{nav("Continue without saving tags", { quiet: true })}</form>
      </>
    );
  }

  const finish = async (e: FormEvent) => {
    e.preventDefault();
    const done = await action.run("save", async () => {
      // Consent is its own request; finishing setup never turns it on by itself (MN-001, MN-016).
      if (listed) await api.putDirectoryConsent(true);
      return api.putMyProfile(toProfileUpdate(profile, { onboarding_completed: true }));
    });
    if (!done) return;
    refresh();
    router.push("/discover");
  };
  const choice = (value: boolean, title: string, text: string) => (
    <label className={cx("flex cursor-pointer items-start gap-3 rounded-control border px-3 py-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent", listed === value ? "border-base-1 bg-tint" : "border-line-strong bg-surface")}>
      <input type="radio" name={name} checked={listed === value} onChange={() => setListed(value)} className="mt-0.5 size-5 flex-none accent-base-1" />
      <span><span className="block font-semibold">{title}</span><span className="text-muted">{text}</span></span>
    </label>
  );
  return (
    <form onSubmit={finish}>
      <h1 className="text-h1">Would you like to be listed?</h1>
      <p className="mt-1 text-muted">You are not listed unless you choose to be. You can change this at any time from your profile.</p>
      <fieldset className="mt-5 space-y-2">
        <legend className="sr-only">Directory listing</legend>
        {choice(false, "Not listed", "Nobody can find you by browsing. You can still browse, join circles and reconnect after events.")}
        {choice(true, "List me in the directory", "Other signed-in people can find your card in Discover and in suggestions.")}
      </fieldset>
      <div className="mt-4">
        <ConsequenceSummary
          title={listed ? "If you are listed" : "If you stay not listed"}
          items={listed
            ? ["Your name, stage and the fields you marked Public appear on your card.",
               "Your contact details are never on your card. They are shared only with a connection, and only when you both turn sharing on.",
               "Fields marked Private: matching stay off your card.",
               "You can turn this off at any time; you then disappear from Discover straight away."]
            : ["You do not appear in Discover or in anyone's suggestions.",
               "After an event you attended, you can still choose to appear on that event's reconnection list.",
               "You can ask to connect with people you find, and they will then see your card."]}
        />
      </div>
      {action.error && <div className="mt-4"><ErrorBanner error={action.error} what="finish setup" /></div>}
      {nav("Finish")}
      {!listed && <div className="mt-3"><Banner tone="info" live={false}>Finishing does not turn on any listing.</Banner></div>}
    </form>
  );
}
