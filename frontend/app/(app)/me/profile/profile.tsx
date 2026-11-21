"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRoleTools, useSignOut } from "@/components/app-shell";
import { ProfileAssistant } from "@/components/profile-assistant";
import {
  Banner, Button, Card, Chip, ConsequenceSummary, ErrorBanner, Field, LinkButton, PageHeader, PRIVATE_MATCHING_HELP,
  Select, SkeletonCards, TagPicker, TextInput, Toggle, VisibilityToggle,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { OwnProfile, S, Visibility } from "@/lib/api/types";
import { useSession, useToast, useVocab } from "@/lib/app-context";
import { formatDateTime } from "@/lib/format";
import { overLimit, toProfileUpdate } from "@/lib/profile";
import { useAction, useQuery } from "@/lib/use-query";

export function Profile() {
  const profile = useQuery("me:profile", () => api.getMyProfile());
  const roleTools = useRoleTools();
  const signOut = useSignOut();
  const { user } = useSession();

  return (
    <>
      <PageHeader title="Your profile" lede="Only your name and stage are needed. You choose who sees everything else." />
      <div className="mt-5 max-w-3xl space-y-6">
        {profile.error && <ErrorBanner error={profile.error} what="load your profile" onRetry={profile.reload} />}
        {profile.loading && <SkeletonCards count={2} label="Loading your profile" />}
        {profile.data && (
          <>
            <Listing profile={profile.data} onProfile={profile.setData} />
            {/* The form re-mounts after a save elsewhere so it always starts from saved values. */}
            <ProfileForm key={profile.data.updated_at} profile={profile.data} onProfile={profile.setData} />
            <Card>
              <section aria-labelledby="assistant" className="scroll-mt-4">
                <h2 id="assistant" className="text-title">Profile assistant</h2>
                <p className="mb-4 mt-1 text-muted">Describe yourself and get a draft of tags to check. Nothing is saved until you say so.</p>
                <ProfileAssistant profile={profile.data} onSaved={profile.setData} />
              </section>
            </Card>
          </>
        )}

        <Card>
          <section aria-labelledby="account">
            <h2 id="account" className="text-title">Account</h2>
            <p className="mt-1 text-muted">Signed in as {user?.display_name} (a made-up persona).</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {roleTools.map((tool) => (
                <LinkButton key={tool.href} href={tool.href} className="lg:hidden">
                  <tool.icon aria-hidden size={18} />
                  {tool.label}
                </LinkButton>
              ))}
              <LinkButton href="/onboarding/1" variant="quiet">Go through the guided start again</LinkButton>
              <Button onClick={signOut}>
                <LogOut aria-hidden size={18} />
                Sign out
              </Button>
            </div>
          </section>
        </Card>
      </div>
    </>
  );
}

/** Directory consent has its own request: saving the profile never changes it (MN-001). */
function Listing({ profile, onProfile }: { profile: OwnProfile; onProfile: (p: OwnProfile) => void }) {
  const action = useAction();
  const toast = useToast();
  const listed = profile.directory_listed;
  const change = async () => {
    const next = await action.run("consent", () => api.putDirectoryConsent(!listed));
    if (!next) return;
    onProfile(next);
    toast(next.directory_listed ? "You are now listed in the directory." : "You are no longer listed. Your connections are unchanged.");
  };
  return (
    <Card>
      <section aria-labelledby="listing">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="listing" className="text-title">Directory listing</h2>
          <Chip tone={listed ? "base" : "outline"}>{listed ? "Listed" : "Not listed"}</Chip>
        </div>
        <div className="mt-3">
          <ConsequenceSummary
            title={listed ? "While you are listed" : "If you choose to be listed"}
            items={[
              "Signed-in people can find your card in Discover and in AI suggestions.",
              "Your card shows your name, stage and the fields marked Public. Never your contact details.",
              listed ? "Turning this off removes you from Discover straight away. Existing connections stay." : "You can turn it off again at any time.",
            ]}
          />
        </div>
        {action.error && <div className="mt-3"><ErrorBanner error={action.error} what="change your listing" /></div>}
        <Button onClick={change} busy={action.pending === "consent"} className="mt-3">
          {listed ? "Stop listing me" : "List me in the directory"}
        </Button>
      </section>
    </Card>
  );
}

function ProfileForm({ profile, onProfile }: { profile: OwnProfile; onProfile: (p: OwnProfile) => void }) {
  const { vocab, label } = useVocab();
  const { refresh } = useSession();
  const toast = useToast();
  const action = useAction();
  const [form, setForm] = useState(() => toProfileUpdate(profile));
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof S["ProfileUpdate"]>(key: K, value: S["ProfileUpdate"][K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  };
  const visibility = (field: S["ProfileField"]) => (
    <VisibilityToggle
      fieldLabel={label(field)}
      value={(form.visibility?.[field] ?? "public") as Visibility}
      onChange={(v) => set("visibility", { ...form.visibility, [field]: v })}
    />
  );
  const summaryMax = vocab.limits.summary_max ?? 200;
  const faithMax = vocab.limits.faith_context_max ?? 80;
  const err = (field: string) => action.error?.fieldMessage(field);
  const summaryError = overLimit(form.summary, summaryMax) ?? err("summary");
  const faithError = overLimit(form.faith_context, faithMax) ?? err("faith_context");
  const contact = form.contact ?? {};

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = await action.run("save", () => api.putMyProfile(form));
    if (!next) return;
    setSaved(true);
    toast("Profile saved.");
    if (next.display_name !== profile.display_name) refresh();
    onProfile(next);
  };

  return (
    <Card>
      <form onSubmit={submit} noValidate aria-labelledby="about">
        <h2 id="about" className="text-title">About you</h2>
        <p className="mt-1 text-meta text-muted">Last saved {formatDateTime(profile.updated_at)}.</p>
        <div className="mt-3"><Banner tone="info" live={false} title="Who sees each field">{PRIVATE_MATCHING_HELP}</Banner></div>

        <div className="mt-5 space-y-6">
          <Field label="Name" error={err("display_name")}>
            {(p) => <TextInput {...p} value={form.display_name} onChange={(e) => set("display_name", e.target.value)} required />}
          </Field>
          <Field label="Stage" help="Always shown on your card." error={err("stage")}>
            {(p) => (
              <Select {...p} value={form.stage} onChange={(e) => set("stage", e.target.value as S["Stage"])}>
                {vocab.stages.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
          </Field>
          <div>
            <TagPicker label="What you're looking for" options={vocab.looking_for} value={form.looking_for ?? []} max={vocab.limits.tags_max} onChange={(v) => set("looking_for", v)} />
            {visibility("looking_for")}
          </div>
          <div>
            <TagPicker label="Interests" options={vocab.interests} value={form.interests ?? []} max={vocab.limits.tags_max} onChange={(v) => set("interests", v)} />
            {visibility("interests")}
          </div>
          <div>
            <TagPicker label="Challenges" options={vocab.challenges} value={form.challenges ?? []} max={vocab.limits.tags_max} onChange={(v) => set("challenges", v)} />
            {visibility("challenges")}
          </div>
          <div>
            <Field label="Industry" optional>
              {(p) => (
                <Select {...p} value={form.industry ?? ""} onChange={(e) => set("industry", (e.target.value || null) as S["Industry"] | null)}>
                  <option value="">Not set</option>
                  {vocab.industries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              )}
            </Field>
            {visibility("industry")}
          </div>
          <div>
            <Field label="One-line summary" optional help={`${form.summary?.length ?? 0} of ${summaryMax} characters.`} error={summaryError}>
              {(p) => <TextInput {...p} value={form.summary ?? ""} onChange={(e) => set("summary", e.target.value)} />}
            </Field>
            {visibility("summary")}
          </div>
          <div>
            <Field label="Meet-up area" optional help="A broad area only. There is no address or live location.">
              {(p) => (
                <Select {...p} value={form.area ?? ""} onChange={(e) => set("area", (e.target.value || null) as S["Area"] | null)}>
                  <option value="">Not set</option>
                  {vocab.areas.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              )}
            </Field>
            {visibility("area")}
          </div>
          <div>
            <Field label="Meeting preference" optional>
              {(p) => (
                <Select {...p} value={form.meeting_mode ?? ""} onChange={(e) => set("meeting_mode", (e.target.value || null) as S["MeetingMode"] | null)}>
                  <option value="">Not set</option>
                  {vocab.meeting_modes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              )}
            </Field>
            {visibility("meeting_mode")}
          </div>
          <div>
            <TagPicker label="When you can usually meet" options={vocab.time_windows} value={form.time_windows ?? []} onChange={(v) => set("time_windows", v)} />
            {visibility("time_windows")}
          </div>

          <fieldset className="space-y-3 rounded-card border border-line p-3">
            <legend className="px-1 font-semibold">Faith context (optional)</legend>
            <p className="text-meta text-muted">Entirely your choice, in your own words. It is never guessed, checked or required for anything.</p>
            <div>
              <Field label="Your faith context" optional help={`${form.faith_context?.length ?? 0} of ${faithMax} characters.`} error={faithError}>
                {(p) => <TextInput {...p} value={form.faith_context ?? ""} onChange={(e) => set("faith_context", e.target.value)} />}
              </Field>
              {visibility("faith_context")}
            </div>
            <Toggle
              checked={!!form.faith_matching_opt_in}
              onChange={(v) => set("faith_matching_opt_in", v)}
              label="Use my faith context in suggestions"
              help="Off unless you turn it on. When on, it is used only with other people who also turned it on."
            />
          </fieldset>

          <fieldset className="space-y-3 rounded-card border border-line p-3">
            <legend className="px-1 font-semibold">Contact details (optional)</legend>
            <p className="text-meta text-muted">Never on your card. A connection sees these only when you have both turned on sharing for that connection.</p>
            <Field label="Email" optional error={err("email")}>
              {(p) => <TextInput {...p} type="email" autoComplete="email" value={contact.email ?? ""} onChange={(e) => set("contact", { ...contact, email: e.target.value || null })} />}
            </Field>
            <Field label="Phone" optional>
              {(p) => <TextInput {...p} type="tel" autoComplete="tel" value={contact.phone ?? ""} onChange={(e) => set("contact", { ...contact, phone: e.target.value || null })} />}
            </Field>
            <Field label="Other" optional help="For example a messaging handle.">
              {(p) => <TextInput {...p} value={contact.other ?? ""} onChange={(e) => set("contact", { ...contact, other: e.target.value || null })} />}
            </Field>
          </fieldset>
        </div>

        {action.error && <div className="mt-5"><ErrorBanner error={action.error} what="save your profile" /></div>}
        {action.error && <p className="mt-2 text-muted">What you typed is still here.</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" busy={action.pending === "save"} disabled={!!summaryError && !err("summary") || !!faithError && !err("faith_context")}>
            {action.pending === "save" ? "Saving…" : "Save profile"}
          </Button>
          {saved && <span role="status" className="font-semibold text-success">Saved.</span>}
          <Link href="/discover" className="inline-flex min-h-11 items-center underline underline-offset-2">Back to Discover</Link>
        </div>
      </form>
    </Card>
  );
}
