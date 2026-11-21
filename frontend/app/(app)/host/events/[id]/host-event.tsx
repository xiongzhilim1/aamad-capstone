"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Copy } from "lucide-react";
import { useState } from "react";
import { EventStatusChips } from "@/components/cards";
import {
  Banner, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBanner, Field, LinkButton, NotFoundPanel, QueueSection,
  Select, SkeletonCards, TabPanel, Tabs,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { EventDetail, S } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { formatDateTime, formatDay, formatEventWhen } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";
import { EventForm } from "../../../event-form";

type Tab = "event" | "attendance" | "cohosts";

export function HostEvent() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`event:${id}`, () => api.getEvent(id));
  const [tab, setTab] = useState<Tab>("event");
  const e = q.data;

  return (
    <div className="max-w-4xl">
      <Link href="/host" className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
        <ArrowLeft aria-hidden size={18} /> Host tools
      </Link>
      <div className="mt-2">
        {q.error?.notFound ? <NotFoundPanel backHref="/host" backLabel="Back to Host tools" />
          : q.error ? <ErrorBanner error={q.error} what="load this event" onRetry={q.reload} />
          : q.loading || !e ? <SkeletonCards count={2} label="Loading event" />
          : !e.my.can_manage ? <Banner tone="warning" title="Only the event's hosts can use these tools." live={false} />
          : (
            <>
              <h1 className="break-words text-h1">{e.title}</h1>
              <p className="text-muted">{formatEventWhen(e.starts_at, e.ends_at)}</p>
              <div className="mt-2"><EventStatusChips event={e} showState /></div>
              <div className="mt-4">
                <Tabs label="Host tools" value={tab} onChange={setTab} tabs={[
                  { id: "event", label: "Event" },
                  { id: "attendance", label: "Attendance" },
                  { id: "cohosts", label: "Co-hosts" },
                ]} />
                <TabPanel id={tab}>
                  {tab === "event" && <EventTab event={e} onChange={q.setData} />}
                  {tab === "attendance" && <Attendance event={e} />}
                  {tab === "cohosts" && <CoHosts event={e} onChange={q.setData} />}
                </TabPanel>
              </div>
            </>
          )}
      </div>
    </div>
  );
}

function EventTab({ event: e, onChange }: { event: EventDetail; onChange: (e: EventDetail) => void }) {
  const action = useAction();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const editable = e.state === "draft" || e.state === "rejected";
  const lastDecision = e.approvals?.at(-1);

  const step = async (name: string, run: () => Promise<EventDetail>, message: string) => {
    const next = await action.run(name, run);
    if (!next) return;
    setCancelling(false);
    onChange(next);
    toast(message);
  };

  if (editing) return <EventForm event={e} onSaved={(next) => { setEditing(false); onChange(next); }} onCancel={() => setEditing(false)} />;

  return (
    <div className="space-y-4">
      {e.state === "draft" && <Banner tone="info" live={false} title="Draft">Only you, your co-hosts and the admin can see it. Submit it when it&apos;s ready; the admin approves every event.</Banner>}
      {e.state === "submitted" && <Banner tone="info" live={false} title="Waiting for the admin">To change anything, withdraw the submission first.</Banner>}
      {e.state === "rejected" && (
        <Banner tone="warning" live={false} title="The admin didn't approve this event.">
          {lastDecision?.reason ? `Reason: ${lastDecision.reason}` : "No reason was given."} You can edit it and submit again.
        </Banner>
      )}
      {e.state === "approved" && <Banner tone="success" live={false} title="Published">Approved{lastDecision ? ` by ${lastDecision.admin.display_name} on ${formatDay(lastDecision.decided_at)}` : ""}. Anyone signed in can see it.</Banner>}
      {e.state === "cancelled" && <Banner tone="warning" live={false} title="Cancelled" />}
      {action.error && <ErrorBanner error={action.error} what="do that" />}
      <div className="flex flex-wrap gap-2">
        {editable && e.my.is_organiser && <Button variant="primary" onClick={() => step("submit", () => api.submitEvent(e.id), "Submitted. The admin will review it.")} busy={action.pending === "submit"}>Submit for approval</Button>}
        {editable && <Button onClick={() => setEditing(true)}>Edit details</Button>}
        {e.state === "submitted" && e.my.is_organiser && <Button onClick={() => step("withdraw", () => api.withdrawEvent(e.id), "Submission withdrawn. It's a draft again.")} busy={action.pending === "withdraw"}>Withdraw submission</Button>}
        {e.state === "approved" && <LinkButton href={`/events/${e.id}`}>See the public page</LinkButton>}
        {e.state === "approved" && e.my.is_organiser && <Button variant="danger" onClick={() => setCancelling(true)}>Cancel event</Button>}
      </div>
      <ConfirmDialog open={cancelling} onClose={() => setCancelling(false)} onConfirm={() => step("cancel", () => api.cancelEvent(e.id), "Event cancelled.")}
        title="Cancel this event?" confirmLabel="Cancel event" busy={action.pending === "cancel"}>
        <p>It leaves the events list. Registered people see it marked as cancelled. This can&apos;t be undone.</p>
      </ConfirmDialog>
      {(e.approvals?.length ?? 0) > 0 && (
        <section aria-labelledby="decisions">
          <h2 id="decisions" className="text-lead">Admin decisions</h2>
          <ul className="mt-1 space-y-1">
            {e.approvals!.map((a, i) => (
              <li key={i} className="text-meta">{formatDateTime(a.decided_at)} · {a.admin.display_name} · {a.decision === "approve" ? "approved" : "not approved"}{a.reason ? ` · “${a.reason}”` : ""}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** UX-014: registrants to mark, Claims (Approve/Decline), Joined by code (Remove), and the code. */
function Attendance({ event: e }: { event: EventDetail }) {
  const now = useNow();
  const ready = e.state === "approved" && Date.parse(e.starts_at) <= now;
  const q = useQuery(e.state === "approved" ? `attendance:${e.id}` : null, () => api.getAttendance(e.id));
  const action = useAction();
  const toast = useToast();
  const [issued, setIssued] = useState<S["CheckinCodeIssued"] | null>(null);
  const [removing, setRemoving] = useState<S["AttendanceRow"] | null>(null);
  const [turningOff, setTurningOff] = useState(false);

  if (e.state !== "approved") return <EmptyState title="Attendance opens once the event is published">The admin approves the event first.</EmptyState>;
  if (q.error) return <ErrorBanner error={q.error} what="load attendance" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading attendance" />;
  const a = q.data;

  const run = async (name: string, call: () => Promise<S["HostAttendance"]>, message: string) => {
    const next = await action.run(name, call);
    if (!next) return;
    q.setData(next);
    toast(message);
  };
  const mark = (row: S["AttendanceRow"], attended: boolean) =>
    run(`m${row.user_id}`, () => api.markAttendance(e.id, row.user_id, attended), attended ? `${row.display_name} marked as attended.` : `${row.display_name} unmarked.`);
  const rotate = async () => {
    const code = await action.run("rotate", () => api.rotateCheckinCode(e.id));
    if (!code) return;
    setIssued(code);
    q.reload();
    toast("New code ready. The old one no longer works.");
  };
  const turnOff = async () => {
    const ok = await action.run("off", async () => (await api.disableCheckinCode(e.id), true));
    setTurningOff(false);
    if (!ok) return;
    setIssued(null);
    q.reload();
    toast("Code turned off. Nobody can use it now.");
  };
  const copy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.code);
      toast("Code copied.");
    } catch {
      toast("Couldn't copy. Select the code and copy it by hand.");
    }
  };

  const c = a.counts;
  return (
    <div className="space-y-8">
      <p className="text-meta text-muted">
        {c.registered} registered · {c.confirmed} confirmed attended ({c.confirmed_by_organiser} by you, {c.confirmed_by_claim} by claim, {c.confirmed_by_code} by code) · {c.claims_pending} claims waiting.
        Registering is not attending.
      </p>
      {!ready && <Banner tone="info" live={false}>Marking attendance opens when the event starts.</Banner>}
      {action.error && <ErrorBanner error={action.error} what="do that" />}

      <QueueSection title="Claims" count={a.claims.length} hint="People who say they were there. Approving lets them reconnect; they still have to opt in.">
        {a.claims.length === 0 ? <p className="text-muted">No claims waiting.</p> : a.claims.map((cl) => (
          <Card key={cl.claim_id} className="flex flex-wrap items-center justify-between gap-2">
            <p><span className="font-semibold">{cl.display_name}</span> <span className="text-meta text-muted">asked {formatDateTime(cl.claimed_at)}</span></p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => run(`a${cl.claim_id}`, () => api.approveClaim(e.id, cl.claim_id), `${cl.display_name} confirmed.`)} busy={action.pending === `a${cl.claim_id}`}>Approve</Button>
              <Button variant="quiet" onClick={() => run(`d${cl.claim_id}`, () => api.declineClaim(e.id, cl.claim_id), `Declined. ${cl.display_name} sees no attendee information.`)} disabled={!!action.pending}>Decline</Button>
            </div>
          </Card>
        ))}
      </QueueSection>

      <QueueSection title="Registered and confirmed" count={a.people.length} hint="Mark who actually came. Marking doesn't list anyone; each person chooses.">
        {a.people.length === 0 ? <p className="text-muted">No one registered.</p> : (
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {a.people.map((row) => {
              const attended = row.attendance === "confirmed";
              return (
                <li key={row.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{row.display_name}</p>
                    <p className="text-meta text-muted">
                      {row.registered ? "Registered" : "Not registered"} · {attended ? `attended${row.source === "claim" ? " (by claim)" : ""}` : row.attendance === "claimed" ? "claimed, see Claims" : "not marked"}
                    </p>
                  </div>
                  <Button variant={attended ? "quiet" : "secondary"} disabled={!ready} busy={action.pending === `m${row.user_id}`} onClick={() => mark(row, !attended)}>
                    {attended ? "Unmark" : "Mark attended"}<span className="sr-only"> {row.display_name}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </QueueSection>

      <QueueSection title="Joined by code" count={a.joined_by_code.length} hint="If someone used a forwarded code, remove them and rotate the code.">
        {a.joined_by_code.length === 0 ? <p className="text-muted">No one has used the code yet.</p> : a.joined_by_code.map((row) => (
          <Card key={row.user_id} className="flex flex-wrap items-center justify-between gap-2">
            <p><span className="font-semibold">{row.display_name}</span> {row.updated_at && <span className="text-meta text-muted">{formatDateTime(row.updated_at)}</span>}</p>
            <Button variant="danger" onClick={() => setRemoving(row)}>Remove</Button>
          </Card>
        ))}
      </QueueSection>
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.display_name}?`} confirmLabel="Remove"
        busy={!!removing && action.pending === `m${removing.user_id}`}
        onConfirm={async () => { if (removing) await mark(removing, false); setRemoving(null); }}>
        <p>They lose access to this event&apos;s reconnection list and come off it if they had opted in.</p>
      </ConfirmDialog>

      <section aria-labelledby="code" className="space-y-3">
        <h2 id="code" className="text-lead">Event code</h2>
        <p className="text-muted">Share a code at the event so people who never registered can confirm they were there. It works until 7 days after the event ends.</p>
        <p className="font-semibold" role="status">
          {a.checkin_code.active ? `A code is active${a.checkin_code.valid_until ? ` until ${formatDateTime(a.checkin_code.valid_until)}` : ""}.` : "No code is active."}
        </p>
        {issued && (
          <Card className="flex flex-wrap items-center gap-3 border-line-strong">
            <p className="font-mono text-display tracking-widest" aria-label={`Code ${issued.code.split("").join(" ")}`}>{issued.code}</p>
            <Button onClick={copy}><Copy aria-hidden size={18} />Copy</Button>
            <p className="w-full text-meta text-muted">Shown once. Rotate to get a new one if you lose it.</p>
          </Card>
        )}
        {a.checkin_code.active && !issued && <p className="text-meta text-muted">For safety the code isn&apos;t shown again. Rotate to get a new one.</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={rotate} busy={action.pending === "rotate"}>{a.checkin_code.active ? "Rotate code" : "Create a code"}</Button>
          {a.checkin_code.active && <Button variant="danger" onClick={() => setTurningOff(true)}>Turn off code</Button>}
        </div>
        <ConfirmDialog open={turningOff} onClose={() => setTurningOff(false)} onConfirm={turnOff} title="Turn off the code?" confirmLabel="Turn off" busy={action.pending === "off"}>
          <p>Nobody can confirm with it after this. People already confirmed stay confirmed.</p>
        </ConfirmDialog>
      </section>
    </div>
  );
}

function CoHosts({ event: e, onChange }: { event: EventDetail; onChange: (e: EventDetail) => void }) {
  const personas = useQuery(e.my.is_organiser ? "personas" : null, () => api.listPersonas());
  const action = useAction();
  const toast = useToast();
  const [pick, setPick] = useState("");
  const candidates = personas.data?.filter((p) => p.id !== e.organiser.id && !e.co_hosts.some((c) => c.id === p.id)) ?? [];

  const change = async (userId: string, add: boolean, name: string) => {
    const next = await action.run(userId, () => (add ? api.addCoHost(e.id, userId) : api.removeCoHost(e.id, userId)));
    if (!next) return;
    onChange(next);
    setPick("");
    toast(add ? `${name} can now help run this event.` : `${name} is no longer a co-host.`);
  };

  return (
    <div className="space-y-4">
      <p className="text-muted">Co-hosts can edit a draft and mark attendance. They can&apos;t submit or publish, and they see nobody&apos;s private connections.</p>
      {e.co_hosts.length === 0 ? <p>No co-hosts yet.</p> : (
        <ul className="space-y-2">
          {e.co_hosts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2">
              <Chip tone="outline">{c.display_name}</Chip>
              {e.my.is_organiser && <Button variant="quiet" onClick={() => change(c.id, false, c.display_name)} busy={action.pending === c.id}>Remove<span className="sr-only"> {c.display_name}</span></Button>}
            </li>
          ))}
        </ul>
      )}
      {action.error && <ErrorBanner error={action.error} what="change co-hosts" />}
      {e.my.is_organiser ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56">
            <Field label="Add a co-host" help="Demo: chosen from the personas.">
              {(p) => (
                <Select {...p} value={pick} onChange={(x) => setPick(x.target.value)}>
                  <option value="">Choose a person</option>
                  {candidates.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <Button disabled={!pick} busy={action.pending === pick} onClick={() => change(pick, true, candidates.find((c) => c.id === pick)?.display_name ?? "They")}>Add co-host</Button>
        </div>
      ) : <p className="text-meta text-muted">Only the organiser can change co-hosts.</p>}
    </div>
  );
}
