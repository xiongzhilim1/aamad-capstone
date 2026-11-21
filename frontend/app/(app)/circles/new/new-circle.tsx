"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleAlert } from "lucide-react";
import {
  useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode,
} from "react";
import {
  Banner, Button, Chip, ConfirmDialog, ConsequenceSummary, EmptyState, ErrorBanner, Field, LinkButton, PageHeader, Select,
  Sheet, TagPicker, Textarea, TextInput, Toggle,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import { ApiError, toApiError } from "@/lib/api/http";
import type { S, TagValue } from "@/lib/api/types";
import { useSession, useToast, useVocab } from "@/lib/app-context";
import { useQuery } from "@/lib/use-query";

/**
 * Admin: create a circle (ux.md §2 "Admin: create a circle", UX-017 to UX-023).
 * POST /circles is admin only; the facilitator is chosen from GET /admin/users.
 */

type Person = S["AdminUser"];
type FieldKey = "name" | "purpose" | "facilitator_id" | "tags" | "faith_context_label" | "community_label";
/** Form order: the first invalid field in this order receives focus. */
const ORDER: FieldKey[] = ["name", "purpose", "facilitator_id", "tags", "faith_context_label", "community_label"];

const INITIAL = {
  name: "",
  purpose: "",
  tags: [] as TagValue[],
  admission_policy: "approval" as S["AdmissionPolicy"],
  member_list_visibility: "members" as S["MemberListVisibility"],
  area: null as S["Area"] | null,
  meeting_mode: null as S["MeetingMode"] | null,
  faith_tagged: false,
  faith_context_label: "",
  community_tagged: false,
  community_label: "",
};
type Form = typeof INITIAL;
type Errors = Partial<Record<FieldKey, string>>;
type Failure = { kind: "forbidden" | "failed" | "invalid"; error: ApiError };
const without = (errors: Errors, key: string): Errors => Object.fromEntries(Object.entries(errors).filter(([k]) => k !== key));

const BackLink = ({ onClick }: { onClick?: (e: MouseEvent<HTMLAnchorElement>) => void }) => (
  <Link href="/circles" onClick={onClick} className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
    <ArrowLeft aria-hidden size={18} /> Circles
  </Link>
);

export function NewCirclePage() {
  const { user } = useSession();
  // Each visit starts fresh. Next.js keeps a left route mounted but hidden (Activity), so the
  // draft is dropped when this page is hidden: after a create, a discard, or leaving by the nav.
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);

  if (!user?.roles.includes("admin")) {
    return (
      <div className="max-w-3xl">
        <BackLink />
        <div className="mt-2">
          <Banner tone="warning" live={false} title="Only the admin can create circles."
            action={<LinkButton href="/circles">Back to Circles</LinkButton>} />
        </div>
      </div>
    );
  }
  return <NewCircleForm key={generation} me={user} />;
}

/** Where a refused or failed create lands (ux.md §2 Recovery paths). */
function placeFailure(e: ApiError, form: Form): { fields: Errors; failure: Failure | null } {
  if (e.status === 404) {
    return { fields: { facilitator_id: "We couldn't find that person. Choose someone else." }, failure: null };
  }
  if (e.status === 403) return { fields: {}, failure: { kind: "forbidden", error: e } };
  if (e.status !== 422) return { fields: {}, failure: { kind: "failed", error: e } };

  const shown = (k: FieldKey) =>
    (k !== "faith_context_label" || form.faith_tagged) && (k !== "community_label" || form.community_tagged);
  const fields: Errors = {};
  let unplaced = false;
  for (const f of e.fields) {
    const key = f.field.split(".")[0] as FieldKey;
    if (ORDER.includes(key) && shown(key)) fields[key] ??= f.message;
    else unplaced = true;
  }
  if (!e.fields.length) {
    // The "label needs its tag" rules come back without a field name (services/circles.py).
    const key: FieldKey | null = /faith label/i.test(e.message) ? "faith_context_label"
      : /community label/i.test(e.message) ? "community_label" : null;
    if (key && shown(key)) fields[key] = e.message;
    else unplaced = true;
  }
  return { fields, failure: unplaced ? { kind: "invalid", error: e } : null };
}

function NewCircleForm({ me }: { me: S["CurrentUser"] }) {
  const router = useRouter();
  const { refresh } = useSession();
  const { vocab, label } = useVocab();
  const toast = useToast();

  const [form, setForm] = useState<Form>(INITIAL);
  const [facilitator, setFacilitator] = useState<Person | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [peopleVersion, setPeopleVersion] = useState(0);
  const focusChange = useRef(false);
  const [discarding, setDiscarding] = useState(false);
  const controls = useRef<Partial<Record<FieldKey, HTMLElement | null>>>({});
  const facilitatorBox = useRef<HTMLDivElement>(null);

  const dirty = facilitator !== null || JSON.stringify(form) !== JSON.stringify(INITIAL);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => without(e, k));
  };
  const focusField = (k: FieldKey) => {
    const el = k === "facilitator_id" ? facilitatorBox.current : controls.current[k];
    // Inputs take focus themselves; for the picker and the tag chips, the first button does.
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : el?.querySelector("button"))?.focus();
  };
  // Server errors arrive while the controls are still disabled (busy), so focus after that render.
  const focusAfterRender = useRef<FieldKey | null>(null);
  useEffect(() => {
    if (busy || !focusAfterRender.current) return;
    focusField(focusAfterRender.current);
    focusAfterRender.current = null;
  });
  const bind = (k: FieldKey) => (el: HTMLElement | null) => { controls.current[k] = el; };

  // After choosing, the Sheet closes (its effect runs first) and focus goes to Change.
  useEffect(() => {
    if (!focusChange.current || pickerOpen) return;
    focusChange.current = false;
    facilitatorBox.current?.querySelector("button")?.focus();
  }, [pickerOpen]);

  const choose = (p: Person) => {
    setFacilitator(p);
    setErrors((e) => without(e, "facilitator_id"));
    focusChange.current = true;
    setPickerOpen(false);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (submitting.current) return; // a second submit is ignored
    const found: Errors = {};
    if (!form.name.trim()) found.name = "Give the circle a name.";
    if (!form.purpose.trim()) found.purpose = "Say what the circle is for.";
    if (!facilitator) found.facilitator_id = "Choose a facilitator.";
    setErrors(found);
    setFailure(null);
    const first = ORDER.find((k) => found[k]);
    if (first || !facilitator) {
      if (first) focusField(first);
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const created = await api.createCircle({
        name: form.name.trim(),
        purpose: form.purpose.trim(),
        facilitator_id: facilitator.id,
        tags: form.tags,
        admission_policy: form.admission_policy,
        member_list_visibility: form.member_list_visibility,
        area: form.area,
        meeting_mode: form.meeting_mode,
        faith_tagged: form.faith_tagged,
        // A label is sent only while its tag is on, so "a label needs its tag" can't be tripped here.
        faith_context_label: form.faith_tagged ? form.faith_context_label.trim() || null : null,
        community_tagged: form.community_tagged,
        community_label: form.community_tagged ? form.community_label.trim() || null : null,
      });
      toast(facilitator.id === me.id ? "Circle created. You facilitate it." : `Circle created. ${facilitator.display_name} facilitates it.`);
      // Replace, so Back from the new circle returns to the Circles list, not this form.
      router.replace(`/circles/${created.id}`);
    } catch (raw) {
      const error = toApiError(raw);
      submitting.current = false;
      setBusy(false);
      if (error.status === 401) {
        refresh(); // the sign-in gate takes over
        return;
      }
      const placed = placeFailure(error, form);
      setErrors(placed.fields);
      setFailure(placed.failure);
      if (error.status === 404) setPeopleVersion((v) => v + 1); // reload people on the next open
      focusAfterRender.current = ORDER.find((k) => placed.fields[k]) ?? null;
    }
  };

  const cancel = () => (dirty ? setDiscarding(true) : router.push("/circles"));
  const onBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!dirty) return;
    e.preventDefault();
    setDiscarding(true);
  };

  const tagOptions = [...vocab.interests, ...vocab.challenges];
  const isMe = facilitator?.id === me.id;

  return (
    <div className="max-w-3xl">
      <BackLink onClick={onBack} />
      <div className="mt-2">
        <PageHeader title="New circle" lede="You choose who facilitates it. Details can be changed later in the circle's Settings." />
      </div>

      <form className="mt-5 space-y-5" onSubmit={submit} noValidate>
        <Field label="Name" error={errors.name}>
          {(p) => <TextInput {...p} ref={bind("name")} maxLength={80} value={form.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <Field label="What the circle is for" error={errors.purpose} help={`${form.purpose.length} of 400 characters.`}>
          {(p) => <Textarea {...p} ref={bind("purpose")} maxLength={400} value={form.purpose} onChange={(e) => set("purpose", e.target.value)} />}
        </Field>

        <FacilitatorField error={errors.facilitator_id} boxRef={facilitatorBox}>
          {(described) => facilitator ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-line-strong bg-surface px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{facilitator.display_name}{isMe && " (you)"}</p>
                  <p className="text-meta text-muted">{label(facilitator.stage)}</p>
                </div>
                <Button variant="quiet" onClick={() => setPickerOpen(true)} disabled={busy} aria-describedby={described}>
                  Change<span className="sr-only"> facilitator</span>
                </Button>
              </div>
              <div className="mt-2">
                <ConsequenceSummary items={[isMe
                  ? "You'll facilitate this circle and become a member of it."
                  : `${facilitator.display_name} will see this circle's Applicants and Settings, and can open the Private: matching fields of its members and applicants. Each view is logged. They won't get a message about this, so let them know.`]} />
              </div>
            </>
          ) : (
            <Button onClick={() => setPickerOpen(true)} disabled={busy} aria-describedby={described}
              aria-invalid={errors.facilitator_id ? true : undefined}>
              Choose a facilitator
            </Button>
          )}
        </FacilitatorField>
        <FacilitatorPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onChoose={choose} meId={me.id} version={peopleVersion} />

        <div ref={bind("tags")}>
          <TagPicker label="Topics" options={tagOptions} value={form.tags} onChange={(v) => set("tags", v)} max={6} error={errors.tags} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="How people join">
            {(p) => (
              <Select {...p} value={form.admission_policy} onChange={(e) => set("admission_policy", e.target.value as S["AdmissionPolicy"])}>
                <option value="open">Open: anyone can join</option>
                <option value="approval">The facilitator approves each request</option>
              </Select>
            )}
          </Field>
          <Field label="Who sees the member list">
            {(p) => (
              <Select {...p} value={form.member_list_visibility} onChange={(e) => set("member_list_visibility", e.target.value as S["MemberListVisibility"])}>
                <option value="everyone">Anyone signed in</option>
                <option value="members">Members only</option>
                <option value="facilitators">Only the facilitator</option>
              </Select>
            )}
          </Field>
          <Field label="Area" optional>
            {(p) => (
              <Select {...p} value={form.area ?? ""} onChange={(e) => set("area", (e.target.value || null) as S["Area"] | null)}>
                <option value="">Not set</option>
                {vocab.areas.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Meets" optional>
            {(p) => (
              <Select {...p} value={form.meeting_mode ?? ""} onChange={(e) => set("meeting_mode", (e.target.value || null) as S["MeetingMode"] | null)}>
                <option value="">Not set</option>
                {vocab.meeting_modes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
          </Field>
        </div>

        {/* Copied verbatim from the circle Settings tab (UX-018). */}
        <fieldset className="space-y-3 rounded-card border border-line p-3">
          <legend className="px-1 font-semibold">Labels (optional)</legend>
          <Toggle checked={form.faith_tagged} onChange={(v) => set("faith_tagged", v)} label="Faith-centred circle"
            help="Shown on the circle. Joining never adds faith to anyone's profile." />
          {form.faith_tagged && (
            <Field label="Faith label" optional error={errors.faith_context_label}>
              {(p) => <TextInput {...p} ref={bind("faith_context_label")} maxLength={40} value={form.faith_context_label} onChange={(e) => set("faith_context_label", e.target.value)} />}
            </Field>
          )}
          <Toggle checked={form.community_tagged} onChange={(v) => set("community_tagged", v)} label="Community circle"
            help="For people who share a background. Found by browsing only; never used in suggestions." />
          {form.community_tagged && (
            <Field label="Community label" optional help="For example, Filipino." error={errors.community_label}>
              {(p) => <TextInput {...p} ref={bind("community_label")} maxLength={40} value={form.community_label} onChange={(e) => set("community_label", e.target.value)} />}
            </Field>
          )}
        </fieldset>

        {failure?.kind === "forbidden" && (
          <Banner tone="error" title="Only the admin can create circles. Nothing was saved."
            action={<LinkButton href="/circles">Back to Circles</LinkButton>} />
        )}
        {failure?.kind === "failed" && (
          <Banner tone="error" title="Couldn't create the circle. Nothing was saved, and your answers are still here."
            action={<Button onClick={() => submit()}>Try again</Button>}>
            {failure.error.traceId && <p className="text-meta text-muted">Reference: {failure.error.traceId.slice(0, 8)}</p>}
          </Banner>
        )}
        {failure?.kind === "invalid" && <ErrorBanner error={failure.error} what="create the circle" />}

        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Button type="submit" variant="primary" busy={busy} className="w-full md:w-auto">
            {busy ? "Creating circle…" : "Create circle"}
          </Button>
          <Button variant="quiet" onClick={cancel} disabled={busy} className="w-full md:w-auto">Cancel</Button>
        </div>
      </form>

      <ConfirmDialog open={discarding} onClose={() => setDiscarding(false)}
        onConfirm={() => { setDiscarding(false); router.push("/circles"); }}
        title="Discard this circle?" confirmLabel="Discard" cancelLabel="Keep editing">
        <p>Nothing has been saved yet.</p>
      </ConfirmDialog>
    </div>
  );
}

/** Field's label, help and message, around a button control (a `<label for>` would rename the button). */
function FacilitatorField({
  error, boxRef, children,
}: { error?: string; boxRef: React.RefObject<HTMLDivElement | null>; children: (describedBy: string) => ReactNode }) {
  const id = useId();
  const described = [`${id}-help`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <fieldset>
      <legend className="block font-semibold">Facilitator</legend>
      <p id={`${id}-help`} className="text-meta text-muted">They&apos;ll manage who joins and the circle&apos;s settings. You can choose yourself.</p>
      <div ref={boxRef} className="mt-1.5">{children(described)}</div>
      {error && (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1.5 text-body font-semibold text-danger">
          <CircleAlert aria-hidden size={16} className="mt-1 flex-none" />
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Admin first as "(you)", then everyone else by name. No ranking. */
function ordered(people: Person[], meId: string) {
  const byName = (a: Person, b: Person) => a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" });
  return [...people.filter((p) => p.id === meId), ...people.filter((p) => p.id !== meId).sort(byName)];
}

function FacilitatorPicker({
  open, onClose, onChoose, meId, version,
}: { open: boolean; onClose: () => void; onChoose: (p: Person) => void; meId: string; version: number }) {
  // Load on first open, then keep the list; a 404 on create bumps `version` to reload it.
  const [wanted, setWanted] = useState(false);
  if (open && !wanted) setWanted(true);
  const q = useQuery(wanted ? `admin:users:${version}` : null, () => api.listUsers());
  return (
    <Sheet open={open} onClose={onClose} title="Choose a facilitator">
      <PickerBody q={q} meId={meId} onChoose={onChoose} />
    </Sheet>
  );
}

function PickerBody({
  q, meId, onChoose,
}: {
  q: { data?: Person[]; error?: ApiError; loading: boolean; reload: () => void };
  meId: string; onChoose: (p: Person) => void;
}) {
  const { label } = useVocab();
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // Search is focused on open; the dialog's own focus step runs after this mounts.
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 0);
    return () => clearTimeout(t);
  }, []);

  const term = search.trim().toLowerCase();
  const people = q.data ? ordered(q.data, meId).filter((p) => p.display_name.toLowerCase().includes(term)) : [];
  const clear = () => {
    setSearch("");
    input.current?.focus();
  };

  return (
    <div>
      {/* Pinned at the top while the list scrolls beneath. */}
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 bg-surface px-4 pb-3 pt-4">
        <Field label="Search by name">
          {(p) => <TextInput {...p} ref={input} type="search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />}
        </Field>
        {q.data && (
          <p role="status" className="mt-1.5 text-meta text-muted">
            {people.length === 1 ? "1 person matches" : `${people.length} people match`}
          </p>
        )}
      </div>

      {q.error ? (
        <ErrorBanner error={q.error} what="load people" onRetry={q.reload} />
      ) : q.loading || !q.data ? (
        <div role="status" aria-label="Loading people">
          <p className="text-meta text-muted">Loading people</p>
          <ul aria-hidden className="mt-2 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="rounded-control border border-line px-3 py-3">
                <div className="pc-skeleton h-3 w-2/5 rounded-md" />
                <div className="pc-skeleton mt-2 h-3 w-1/4 rounded-md" />
              </li>
            ))}
          </ul>
        </div>
      ) : people.length === 0 ? (
        <EmptyState title={`No one matches "${search.trim()}".`} action={<Button onClick={clear}>Clear search</Button>}>
          Check the spelling.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {people.map((p) => {
            const roles = p.roles.filter((r) => r !== "participant");
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onChoose(p)}
                  className="flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-control px-2 py-2.5 text-left hover:bg-tint"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{p.display_name}{p.id === meId && " (you)"}</span>
                    <span className="block text-meta text-muted">{label(p.stage)}</span>
                  </span>
                  {roles.length > 0 && (
                    <span className="flex flex-wrap gap-1">{roles.map((r) => <Chip key={r} tone="base">{label(r)}</Chip>)}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
