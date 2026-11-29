"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, DoorOpen, Lock, MapPin } from "lucide-react";
import { useState } from "react";
import { CircleLabels } from "@/components/cards";
import { Cover } from "@/components/cover";
import {
  ActionCard, Banner, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBanner, FactTile, Field, Hero, HERO_SIZE, NotFoundPanel,
  SectionLabel, Select, Sheet,
  SkeletonCards, TabPanel, Tabs, TagPicker, Textarea, TextInput, Toggle,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/http";
import type { CircleDetail, S } from "@/lib/api/types";
import { useToast, useVocab } from "@/lib/app-context";
import { formatDay, plural } from "@/lib/format";
import { useAction, useQuery } from "@/lib/use-query";

const VISIBILITY_TEXT: Record<S["MemberListVisibility"], string> = {
  everyone: "Anyone signed in can see who is in this circle.",
  members: "Only members can see who is in this circle.",
  facilitators: "Only the facilitator can see who is in this circle.",
};

export function CircleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`circle:${id}`, () => api.getCircle(id));
  return (
    <div className="mx-auto max-w-5xl">
      {q.data && !q.error && !q.loading ? (
        <Loaded circle={q.data} setData={q.setData} reload={q.reload} />
      ) : (
        <>
          <Link href="/circles" className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
            <ArrowLeft aria-hidden size={18} /> Circles
          </Link>
          <div className="mt-2">
            {q.error?.notFound ? (
              <NotFoundPanel backHref="/circles" backLabel="Back to Circles" />
            ) : q.error ? (
              <ErrorBanner error={q.error} what="load this circle" onRetry={q.reload} />
            ) : (
              <SkeletonCards count={2} label="Loading circle" />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Loaded({ circle, setData, reload }: { circle: CircleDetail; setData: (c: CircleDetail) => void; reload: () => void }) {
  const { label } = useVocab();
  const [tab, setTab] = useState<"about" | "applicants" | "settings">("about");
  const open = circle.admission_policy === "open";
  return (
    <>
      <Hero backHref="/circles" backLabel="Circles">
        <Cover id={circle.id} name={circle.name} variant="hero" className={HERO_SIZE} />
      </Hero>
      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-x-10">
        <div className="min-w-0 space-y-5 lg:col-start-2">
          <header className="space-y-2">
            <h1 className="break-words text-h1">{circle.name}</h1>
            <CircleLabels circle={circle} />
            <p className="break-words text-lead">{circle.purpose}</p>
          </header>
          <div className="space-y-3">
            <FactTile tile={<MapPin size={20} />} title={circle.area ? label(circle.area) : "Area not set"}>
              {circle.meeting_mode ? label(circle.meeting_mode) : "Meeting style not set"}
            </FactTile>
            <FactTile tile={<DoorOpen size={20} />} title={open ? "Open: join straight away." : "The facilitator approves each request."}>
              Joining never adds anything to your profile
            </FactTile>
          </div>
          <Membership circle={circle} onChange={setData} />
        </div>

        <div className="min-w-0 lg:col-start-2">
          {circle.i_am_facilitator || circle.pending_applications != null ? (
            <>
              <Tabs label="Circle sections" value={tab} onChange={setTab} tabs={[
                { id: "about", label: "About" },
                { id: "applicants", label: "Applicants", count: circle.pending_applications ?? 0 },
                { id: "settings", label: "Settings" },
              ]} />
              <TabPanel id={tab}>
                {tab === "about" && <About circle={circle} />}
                {tab === "applicants" && <Applicants circle={circle} onChanged={reload} />}
                {tab === "settings" && <Settings key={JSON.stringify(circle)} circle={circle} onChange={setData} />}
              </TabPanel>
            </>
          ) : <About circle={circle} />}
        </div>

        <aside aria-label="At a glance" className="min-w-0 space-y-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section className="space-y-2">
            <SectionLabel>Facilitated by</SectionLabel>
            <ul className="space-y-1">{circle.facilitators.map((f) => <li key={f.id} className="break-words font-semibold">{f.display_name}</li>)}</ul>
          </section>
          {(circle.tags?.length ?? 0) > 0 && (
            <section className="space-y-2">
              <SectionLabel>Topics</SectionLabel>
              <ul aria-label="Topics" className="flex flex-wrap gap-1.5">{circle.tags!.map((t) => <li key={t}><Chip>{label(t)}</Chip></li>)}</ul>
            </section>
          )}
          {circle.member_count != null && (
            <section className="space-y-2"><SectionLabel>Size</SectionLabel><p>{plural(circle.member_count, "member")}</p></section>
          )}
        </aside>
      </div>
    </>
  );
}

/** Every membership control, once per page (UX-031). */
function Membership({ circle, onChange }: { circle: CircleDetail; onChange: (c: CircleDetail) => void }) {
  const action = useAction();
  const toast = useToast();
  const [leaving, setLeaving] = useState(false);
  const open = circle.admission_policy === "open";
  // H-011 (operator decision 2026-11-21): the admin manages every circle (`pending_applications`
  // is set only when `can_manage_circle`), but is not invited to join one they don't belong to.
  const adminOnly = !circle.i_am_facilitator && circle.pending_applications != null && circle.my_membership === "none";

  const refresh = async (message: string) => {
    const next = await api.getCircle(circle.id);
    onChange(next);
    toast(message);
  };
  const join = async () => {
    const r = await action.run("join", () => api.joinCircle(circle.id));
    if (r) await refresh(r.membership === "member" ? `You joined ${circle.name}.` : `Asked to join ${circle.name}. The facilitator will reply.`);
  };
  const leave = async () => {
    const wasMember = circle.my_membership === "member";
    const outcome = await action.run("leave", async () => {
      try {
        await api.leaveCircle(circle.id);
        return "left" as const;
      } catch (e) {
        // A facilitator is a member and can't leave (operator decision 2026-11-21). Only reachable
        // from a stale page, e.g. the admin named them facilitator after it loaded: show the chip.
        if (e instanceof ApiError && e.code === "facilitator_cannot_leave") return e.message;
        throw e;
      }
    });
    setLeaving(false);
    if (outcome === "left") await refresh(wasMember ? `You left ${circle.name}.` : "Request withdrawn.");
    else if (outcome) await refresh(outcome);
  };

  return (
    <ActionCard title="Membership">
      {action.error && <ErrorBanner error={action.error} what="do that" />}
      <div className="flex flex-wrap items-center gap-2">
        {circle.i_am_facilitator && <Chip tone="base">You facilitate this circle</Chip>}
        {adminOnly && <p className="text-meta text-muted">You manage this circle as the admin.</p>}
        {!circle.i_am_facilitator && !adminOnly && circle.my_membership === "none" && <Button variant="primary" onClick={join} busy={action.pending === "join"}>{open ? "Join circle" : "Ask to join"}</Button>}
        {!circle.i_am_facilitator && circle.my_membership === "applicant" && (
          <><Chip>Asked to join · waiting for the facilitator</Chip><Button variant="quiet" onClick={leave} busy={action.pending === "leave"}>Withdraw request</Button></>
        )}
        {!circle.i_am_facilitator && circle.my_membership === "member" && (
          <><Chip tone="base">You&apos;re a member</Chip><Button variant="quiet" onClick={() => setLeaving(true)}>Leave circle</Button></>
        )}
      </div>
      <ConfirmDialog open={leaving} onClose={() => setLeaving(false)} onConfirm={leave} title={`Leave ${circle.name}?`} confirmLabel="Leave circle" busy={action.pending === "leave"}>
        <p>You stop being a member straight away. Nobody is told why.</p>
      </ConfirmDialog>
    </ActionCard>
  );
}

function About({ circle }: { circle: CircleDetail }) {
  return (
    <div className="space-y-5">
      <section aria-labelledby="members">
        <h2 id="members" className="text-title">Members</h2>
        <p className="text-meta text-muted">{VISIBILITY_TEXT[circle.member_list_visibility]}</p>
        {circle.members ? (
          circle.members.length ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {circle.members.map((m) => <li key={m.id}><MemberChip circle={circle} person={m} /></li>)}
            </ul>
          ) : <p className="mt-2 text-muted">No members yet.</p>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-muted"><Lock aria-hidden size={16} /> The member list isn&apos;t shown to you.</p>
        )}
      </section>

      {(circle.linked_events?.length ?? 0) > 0 && (
        <section aria-labelledby="gatherings">
          <h2 id="gatherings" className="text-title">Gatherings</h2>
          <p className="text-meta text-muted">Registering for an event doesn&apos;t make you a member.</p>
          <ul className="mt-2 space-y-2">
            {circle.linked_events!.map((e) => (
              <li key={e.id}><Link href={`/events/${e.id}`} className="underline underline-offset-2">{e.title}</Link> <span className="text-meta text-muted">{formatDay(e.starts_at)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Facilitators may view a member's "Private: matching" fields; every view is logged (CR-016).
 * Facilitator entries are labelled and never open the viewer: they hold no membership row,
 * so the API returns 404 for them. */
function MemberChip({ circle, person }: { circle: CircleDetail; person: S["CircleMember"] }) {
  const [open, setOpen] = useState(false);
  if (person.is_facilitator) {
    return <Chip tone="outline">{person.display_name} <span className="text-muted">· Facilitator</span></Chip>;
  }
  if (!circle.i_am_facilitator) return <Chip tone="outline">{person.display_name}</Chip>;
  return (
    <>
      <Button variant="secondary" className="min-h-9 py-1" onClick={() => setOpen(true)}>{person.display_name}</Button>
      <MatchingFieldsSheet open={open} onClose={() => setOpen(false)} circleId={circle.id} person={person} />
    </>
  );
}

export function MatchingFieldsSheet({
  open, onClose, circleId, person,
}: { open: boolean; onClose: () => void; circleId: string | null; person: S["PersonRef"] }) {
  const { label } = useVocab();
  const q = useQuery(open ? `matching:${circleId}:${person.id}` : null, () =>
    circleId ? api.getMemberMatchingFields(circleId, person.id) : api.getUserMatchingFields(person.id));
  const entries = Object.entries(q.data?.fields ?? {});
  return (
    <Sheet open={open} onClose={onClose} title={`${person.display_name}: Private: matching fields`}>
      <div className="space-y-3">
        <Banner tone="info" live={false}>This view is logged with your name and the time. {person.display_name} chose to keep these off their card; don&apos;t share them.</Banner>
        {q.error && <ErrorBanner error={q.error} what="show these fields" />}
        {q.loading && <p role="status" className="text-muted">Loading…</p>}
        {q.data && (entries.length ? (
          <dl className="grid gap-x-4 gap-y-1 md:grid-cols-[auto_1fr]">
            {entries.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold">{label(k)}</dt>
                <dd>{Array.isArray(v) ? v.map((x) => label(x)).join(", ") : v ? label(v) : "Not set"}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="text-muted">{person.display_name} has no Private: matching fields.</p>)}
      </div>
    </Sheet>
  );
}

function Applicants({ circle, onChanged }: { circle: CircleDetail; onChanged: () => void }) {
  const { label } = useVocab();
  const q = useQuery(`applicants:${circle.id}`, () => api.listApplications(circle.id));
  const action = useAction();
  const toast = useToast();
  const [viewing, setViewing] = useState<S["PersonRef"] | null>(null);

  const decide = async (user: S["Applicant"], approve: boolean) => {
    const ok = await action.run(user.user_id, async () => {
      if (approve) await api.approveApplication(circle.id, user.user_id);
      else await api.declineApplication(circle.id, user.user_id);
      return true;
    });
    if (!ok) return;
    toast(approve ? `${user.display_name} is now a member.` : `Declined. ${user.display_name} isn't told why.`);
    q.reload();
    onChanged();
  };

  if (q.error) return <ErrorBanner error={q.error} what="load applicants" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading applicants" />;
  if (!q.data.length) return <EmptyState title="No one is waiting">New requests to join appear here.</EmptyState>;
  return (
    <div className="space-y-3">
      {action.error && <ErrorBanner error={action.error} what="answer that request" />}
      {q.data.map((a) => (
        <Card key={a.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-lead">{a.display_name}</h3>
            <p className="text-meta text-muted">{label(a.stage)} · asked {formatDay(a.applied_at)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" onClick={() => setViewing({ id: a.user_id, display_name: a.display_name })}>Private: matching fields</Button>
            <Button onClick={() => decide(a, true)} busy={action.pending === a.user_id}>Approve</Button>
            <Button variant="quiet" onClick={() => decide(a, false)} disabled={!!action.pending}>Decline</Button>
          </div>
        </Card>
      ))}
      {viewing && <MatchingFieldsSheet open onClose={() => setViewing(null)} circleId={circle.id} person={viewing} />}
    </div>
  );
}

function Settings({ circle, onChange }: { circle: CircleDetail; onChange: (c: CircleDetail) => void }) {
  const { vocab } = useVocab();
  const action = useAction();
  const toast = useToast();
  const [form, setForm] = useState({
    name: circle.name, purpose: circle.purpose, tags: circle.tags ?? [], admission_policy: circle.admission_policy,
    member_list_visibility: circle.member_list_visibility, area: circle.area ?? null, meeting_mode: circle.meeting_mode ?? null,
    faith_tagged: !!circle.faith_tagged, faith_context_label: circle.faith_context_label ?? "",
    community_tagged: !!circle.community_tagged, community_label: circle.community_label ?? "",
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const err = (f: string) => action.error?.fieldMessage(f);

  const save = async () => {
    const next = await action.run("save", () => api.updateCircle(circle.id, {
      ...form,
      faith_context_label: form.faith_tagged ? form.faith_context_label.trim() || null : null,
      community_label: form.community_tagged ? form.community_label.trim() || null : null,
    }));
    if (!next) return;
    onChange(next);
    toast("Circle saved.");
  };
  const tagOptions = [...vocab.interests, ...vocab.challenges];

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
      <Field label="Name" error={err("name")}>{(p) => <TextInput {...p} maxLength={80} value={form.name} onChange={(e) => set("name", e.target.value)} />}</Field>
      <Field label="What the circle is for" error={err("purpose")} help={`${form.purpose.length} of 400 characters.`}>
        {(p) => <Textarea {...p} maxLength={400} value={form.purpose} onChange={(e) => set("purpose", e.target.value)} />}
      </Field>
      <TagPicker label="Topics" options={tagOptions} value={form.tags} onChange={(v) => set("tags", v)} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="How people join">
          {(p) => (
            <Select {...p} value={form.admission_policy} onChange={(e) => set("admission_policy", e.target.value as S["AdmissionPolicy"])}>
              <option value="open">Open: anyone can join</option>
              <option value="approval">I approve each request</option>
            </Select>
          )}
        </Field>
        <Field label="Who sees the member list">
          {(p) => (
            <Select {...p} value={form.member_list_visibility} onChange={(e) => set("member_list_visibility", e.target.value as S["MemberListVisibility"])}>
              <option value="everyone">Anyone signed in</option>
              <option value="members">Members only</option>
              <option value="facilitators">Only me</option>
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
      <fieldset className="space-y-3 rounded-card border border-line p-3">
        <legend className="px-1 font-semibold">Labels (optional)</legend>
        <Toggle checked={form.faith_tagged} onChange={(v) => set("faith_tagged", v)} label="Faith-centred circle"
          help="Shown on the circle. Joining never adds faith to anyone's profile." />
        {form.faith_tagged && (
          <Field label="Faith label" optional error={err("faith_context_label")}>
            {(p) => <TextInput {...p} maxLength={40} value={form.faith_context_label} onChange={(e) => set("faith_context_label", e.target.value)} />}
          </Field>
        )}
        <Toggle checked={form.community_tagged} onChange={(v) => set("community_tagged", v)} label="Community circle"
          help="For people who share a background. Found by browsing only; never used in suggestions." />
        {form.community_tagged && (
          <Field label="Community label" optional help="For example, Filipino." error={err("community_label")}>
            {(p) => <TextInput {...p} maxLength={40} value={form.community_label} onChange={(e) => set("community_label", e.target.value)} />}
          </Field>
        )}
      </fieldset>
      {action.error && !action.error.fields.length && <ErrorBanner error={action.error} what="save the circle" />}
      <Button type="submit" variant="primary" busy={action.pending === "save"}>Save circle</Button>
    </form>
  );
}
