"use client";

import { useState } from "react";
import { MatchingFieldsSheet } from "../circles/[id]/circle";
import {
  Banner, Button, Card, Chip, ConfirmDialog, cx, EmptyState, ErrorBanner, Field, PageHeader, SkeletonCards, TabPanel, Tabs,
  Textarea, TextInput, Toggle,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { EventDetail, S } from "@/lib/api/types";
import { useSession, useToast, useVocab } from "@/lib/app-context";
import { formatDateTime, formatEventWhen, formatPrice, orUnknown } from "@/lib/format";
import { useAction, useQuery } from "@/lib/use-query";

type Tab = "queue" | "reports" | "venues" | "roles" | "access" | "metrics";

export function Admin() {
  const { user } = useSession();
  const [tab, setTab] = useState<Tab>("queue");
  if (!user?.roles.includes("admin")) {
    return <Banner tone="warning" title="Only the admin can open this area." live={false}>Sign in as Ada (Admin) to see it.</Banner>;
  }
  return (
    <>
      <PageHeader title="Admin" lede="Every event is approved here before anyone can see it. All figures are synthetic." />
      <div className="mt-4">
        <Tabs label="Admin sections" value={tab} onChange={setTab} tabs={[
          { id: "queue", label: "Event queue" }, { id: "reports", label: "Reports" }, { id: "venues", label: "Venues" },
          { id: "roles", label: "Roles" }, { id: "access", label: "Staff access log" }, { id: "metrics", label: "Metrics" },
        ]} />
        <TabPanel id={tab}>
          {tab === "queue" && <Queue />}
          {tab === "reports" && <Reports />}
          {tab === "venues" && <Venues />}
          {tab === "roles" && <Roles />}
          {tab === "access" && <AccessLog />}
          {tab === "metrics" && <Metrics />}
        </TabPanel>
      </div>
    </>
  );
}

/** UX-009: approve or reject with an optional reason; the decision stays visible. */
function Queue() {
  const q = useQuery("admin:queue", () => api.eventQueue());
  const [selected, setSelected] = useState<string | null>(null);
  const [decided, setDecided] = useState<EventDetail[]>([]);
  const current = q.data?.find((e) => e.id === selected) ?? q.data?.[0];

  if (q.error) return <ErrorBanner error={q.error} what="load the queue" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading the queue" />;
  return (
    <div className="space-y-6">
      {q.data.length === 0 ? (
        <EmptyState title="The queue is clear">Submitted events appear here.</EmptyState>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-6">
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full text-left">
              <caption className="sr-only">Events waiting for approval</caption>
              <thead className="border-b border-line text-meta text-muted">
                <tr><th scope="col" className="px-3 py-2">Event</th><th scope="col" className="px-3 py-2">Organiser</th><th scope="col" className="hidden px-3 py-2 md:table-cell">When</th></tr>
              </thead>
              <tbody>
                {q.data.map((e) => (
                  <tr key={e.id} className={cx("border-b border-line last:border-0", current?.id === e.id && "bg-tint")}>
                    <th scope="row" className="px-3 py-2">
                      <button type="button" onClick={() => setSelected(e.id)} aria-current={current?.id === e.id || undefined}
                        className="min-h-11 text-left font-semibold underline underline-offset-2">{e.title}</button>
                      {e.added_after_event && <div><Chip tone="outline">Added after the event</Chip></div>}
                    </th>
                    <td className="px-3 py-2">{e.organiser.display_name}</td>
                    <td className="hidden px-3 py-2 md:table-cell">{formatEventWhen(e.starts_at, e.ends_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {current && (
            <Decide key={current.id} event={current} onDecided={(d) => { setDecided((x) => [d, ...x]); setSelected(null); q.reload(); }} />
          )}
        </div>
      )}
      {decided.length > 0 && (
        <section aria-labelledby="decided">
          <h2 id="decided" className="text-lead">Decided just now</h2>
          <ul className="mt-2 space-y-2">
            {decided.map((d) => {
              const last = d.approvals?.at(-1);
              return (
                <li key={d.id}>
                  <Card className="py-3">
                    <span className="font-semibold">{d.title}</span> · {last?.decision === "approve" ? "Approved, now published" : "Not approved, returned to the organiser"}
                    {last && <span className="text-meta text-muted"> · {formatDateTime(last.decided_at)}{last.reason ? ` · “${last.reason}”` : ""}</span>}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Decide({ event: e, onDecided }: { event: EventDetail; onDecided: (e: EventDetail) => void }) {
  const action = useAction();
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const decide = async (decision: S["Decision"]) => {
    const next = await action.run(decision, () => api.decideEvent(e.id, { decision, reason: decision === "reject" ? reason.trim() || null : null }));
    if (!next) return;
    toast(decision === "approve" ? `${e.title} is approved and published.` : `${e.title} was returned to ${e.organiser.display_name}.`);
    onDecided(next);
  };
  return (
    <Card className="mt-4 space-y-3 lg:sticky lg:top-4 lg:mt-0">
      <h2 className="break-words text-title">{e.title}</h2>
      <dl className="grid gap-x-4 gap-y-1 md:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Organiser</dt><dd>{e.organiser.display_name}{e.co_hosts.length ? ` with ${e.co_hosts.map((c) => c.display_name).join(", ")}` : ""}</dd>
        <dt className="font-semibold">When</dt><dd>{formatEventWhen(e.starts_at, e.ends_at)}</dd>
        <dt className="font-semibold">Where</dt><dd>{e.mode === "online" ? "Online" : e.venue?.name ?? e.venue_text ?? "Not given"}</dd>
        <dt className="font-semibold">Price</dt><dd>{formatPrice(e.price_amount, e.price_currency)}{e.includes ? ` · ${e.includes}` : ""}</dd>
        <dt className="font-semibold">Capacity</dt><dd>{orUnknown(e.capacity)}</dd>
        {e.circle && (<><dt className="font-semibold">Circle</dt><dd>{e.circle.display_name}</dd></>)}
      </dl>
      {e.description && <p className="whitespace-pre-line break-words">{e.description}</p>}
      {action.error && <ErrorBanner error={action.error} what="record that decision" />}
      {rejecting ? (
        <div className="space-y-3">
          <Field label="Reason for the organiser" optional help="Up to 500 characters.">
            {(p) => <Textarea {...p} maxLength={500} value={reason} onChange={(x) => setReason(x.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={() => decide("reject")} busy={action.pending === "reject"}>Reject event</Button>
            <Button variant="quiet" onClick={() => setRejecting(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => decide("approve")} busy={action.pending === "approve"}>Approve and publish</Button>
          <Button onClick={() => setRejecting(true)}>Reject…</Button>
        </div>
      )}
    </Card>
  );
}

function Reports() {
  const q = useQuery("admin:reports", () => api.listReports());
  if (q.error) return <ErrorBanner error={q.error} what="load reports" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading reports" />;
  return (
    <div className="space-y-3">
      <p className="text-muted">Reports are never shown to the person reported. Actions on a report aren&apos;t part of this demo (future work).</p>
      {q.data.length === 0 ? <EmptyState title="No reports" /> : q.data.map((r) => (
        <Card key={r.id}>
          <p><span className="font-semibold">{r.reporter.display_name}</span> reported <span className="font-semibold">{r.subject.display_name}</span></p>
          <p className="text-meta text-muted">{formatDateTime(r.created_at)}</p>
          <p className="mt-1 break-words">{r.reason}</p>
        </Card>
      ))}
    </div>
  );
}

const EMPTY_VENUE: S["VenueWrite"] = { name: "", area: null, address_hint: null, capacity: null, notes: null };

function Venues() {
  const q = useQuery("admin:venues", () => api.listVenues());
  const action = useAction();
  const toast = useToast();
  const [editing, setEditing] = useState<{ id: string | null; form: S["VenueWrite"] } | null>(null);
  const [deleting, setDeleting] = useState<S["Venue"] | null>(null);

  const save = async () => {
    if (!editing) return;
    const { id, form } = editing;
    const ok = await action.run("save", () => (id ? api.updateVenue(id, form) : api.createVenue(form)));
    if (!ok) return;
    setEditing(null);
    toast("Venue saved.");
    q.reload();
  };
  const remove = async () => {
    if (!deleting) return;
    const ok = await action.run("delete", async () => (await api.deleteVenue(deleting.id), true));
    setDeleting(null);
    if (ok) { toast("Venue removed."); q.reload(); }
  };
  const set = (k: keyof S["VenueWrite"], v: string) =>
    setEditing((x) => x && { ...x, form: { ...x.form, [k]: k === "capacity" ? (v ? Number(v) : null) : v || (k === "name" ? "" : null) } });

  if (q.error) return <ErrorBanner error={q.error} what="load venues" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading venues" />;
  return (
    <div className="space-y-4">
      <p className="text-muted">A list of places organisers can pick. There is no booking or payment. Empty fields show as &ldquo;Unknown&rdquo;.</p>
      {!editing && <Button onClick={() => setEditing({ id: null, form: EMPTY_VENUE })}>Add a venue</Button>}
      {editing && (
        <Card className="space-y-3">
          <h2 className="text-lead">{editing.id ? "Edit venue" : "New venue"}</h2>
          <Field label="Name" error={action.error?.fieldMessage("name")}>{(p) => <TextInput {...p} maxLength={120} value={editing.form.name} onChange={(x) => set("name", x.target.value)} />}</Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Area" optional>{(p) => <TextInput {...p} value={editing.form.area ?? ""} onChange={(x) => set("area", x.target.value)} />}</Field>
            <Field label="Capacity" optional>{(p) => <TextInput {...p} type="number" min={1} value={editing.form.capacity ?? ""} onChange={(x) => set("capacity", x.target.value)} />}</Field>
          </div>
          <Field label="Directions" optional>{(p) => <TextInput {...p} value={editing.form.address_hint ?? ""} onChange={(x) => set("address_hint", x.target.value)} />}</Field>
          <Field label="Notes" optional>{(p) => <TextInput {...p} value={editing.form.notes ?? ""} onChange={(x) => set("notes", x.target.value)} />}</Field>
          {action.error && !action.error.fields.length && <ErrorBanner error={action.error} what="save the venue" />}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={save} busy={action.pending === "save"} disabled={!editing.form.name.trim()}>Save venue</Button>
            <Button variant="quiet" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </Card>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {q.data.map((v) => (
          <li key={v.id}>
            <Card>
              <div className="flex flex-wrap items-center gap-2"><h3 className="text-lead">{v.name}</h3>{v.synthetic && <Chip tone="outline">Synthetic</Chip>}</div>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-meta">
                <dt className="text-muted">Area</dt><dd>{orUnknown(v.area)}</dd>
                <dt className="text-muted">Directions</dt><dd>{orUnknown(v.address_hint)}</dd>
                <dt className="text-muted">Capacity</dt><dd>{orUnknown(v.capacity)}</dd>
                <dt className="text-muted">Notes</dt><dd>{orUnknown(v.notes)}</dd>
              </dl>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => setEditing({ id: v.id, form: { name: v.name, area: v.area ?? null, address_hint: v.address_hint ?? null, capacity: v.capacity ?? null, notes: v.notes ?? null } })}>Edit<span className="sr-only"> {v.name}</span></Button>
                <Button variant="quiet" onClick={() => setDeleting(v)}>Remove<span className="sr-only"> {v.name}</span></Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} title={`Remove ${deleting?.name}?`} confirmLabel="Remove venue" busy={action.pending === "delete"}>
        <p>Events that used it keep their details but lose the link to this venue.</p>
      </ConfirmDialog>
    </div>
  );
}

function Roles() {
  const q = useQuery("admin:users", () => api.listUsers());
  const action = useAction();
  const toast = useToast();
  const { label } = useVocab();
  const [viewing, setViewing] = useState<S["PersonRef"] | null>(null);

  const toggle = async (u: S["AdminUser"], on: boolean) => {
    const ok = await action.run(u.id, () => api.putRoles(u.id, on));
    if (ok) { toast(on ? `${u.display_name} can now create events.` : `${u.display_name} is no longer an organiser.`); q.reload(); }
  };
  if (q.error) return <ErrorBanner error={q.error} what="load people" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={3} label="Loading people" />;
  return (
    <div className="space-y-3">
      <p className="text-muted">Organisers can draft events. Facilitators are set per circle. Opening someone&apos;s Private: matching fields is logged.</p>
      {action.error && <ErrorBanner error={action.error} what="change that role" />}
      <ul className="grid gap-3 md:grid-cols-2">
        {q.data.map((u) => (
          <li key={u.id}>
            <Card className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lead">{u.display_name}</h3>
                {u.roles.filter((r) => r !== "participant").map((r) => <Chip key={r} tone="base">{label(r)}</Chip>)}
              </div>
              <p className="text-meta text-muted">{label(u.stage)}</p>
              <Toggle checked={u.roles.includes("organiser")} disabled={action.pending === u.id} onChange={(on) => toggle(u, on)} label="Organiser" />
              <Button variant="quiet" onClick={() => setViewing({ id: u.id, display_name: u.display_name })}>Private: matching fields<span className="sr-only"> of {u.display_name}</span></Button>
            </Card>
          </li>
        ))}
      </ul>
      {viewing && <MatchingFieldsSheet open onClose={() => { setViewing(null); }} circleId={null} person={viewing} />}
    </div>
  );
}

function AccessLog() {
  const q = useQuery("admin:access", () => api.accessLog());
  const { label } = useVocab();
  if (q.error) return <ErrorBanner error={q.error} what="load the log" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={2} label="Loading the log" />;
  if (q.data.length === 0) return <EmptyState title="No staff views yet">Each time the admin or a facilitator opens someone&apos;s Private: matching fields, it is listed here.</EmptyState>;
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[36rem] text-left">
        <caption className="sr-only">Staff views of Private: matching fields</caption>
        <thead className="border-b border-line text-meta text-muted">
          <tr><th scope="col" className="px-3 py-2">When</th><th scope="col" className="px-3 py-2">Who looked</th><th scope="col" className="px-3 py-2">Whose fields</th><th scope="col" className="px-3 py-2">Fields</th></tr>
        </thead>
        <tbody>
          {q.data.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-0">
              <td className="px-3 py-2">{formatDateTime(r.viewed_at)}</td>
              <td className="px-3 py-2">{r.viewer.display_name} <span className="text-meta text-muted">({label(r.viewer_role)})</span></td>
              <td className="px-3 py-2">{r.subject.display_name}</td>
              <td className="px-3 py-2">{r.fields.length ? r.fields.map((f) => label(f)).join(", ") : "None"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Separate counts with denominators; no combined conversion rate (MD-016). */
function Metrics() {
  const q = useQuery("admin:metrics", () => api.metrics());
  if (q.error) return <ErrorBanner error={q.error} what="load metrics" onRetry={q.reload} />;
  if (q.loading || !q.data) return <SkeletonCards count={3} label="Loading metrics" />;
  const m = q.data;
  const pct = (n: number | null | undefined) => (n == null ? "No calls yet" : `${Math.round(n * 100)}%`);
  return (
    <div className="space-y-6">
      <Banner tone="info" live={false} title="Synthetic data">These figures come from made-up people. Catch-ups are self-reported. Generated {formatDateTime(m.generated_at)}.</Banner>
      <section aria-labelledby="funnel">
        <h2 id="funnel" className="text-title">Funnel</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {m.funnel.map((u) => (
            <li key={u.key}>
              <Card className="h-full">
                <p className="text-meta text-muted">{u.label}</p>
                <p className="text-display font-semibold tabular-nums">{u.count}</p>
                <p className="text-meta">of {u.denominator} {u.denominator_label}</p>
                {u.self_reported && <p className="mt-1"><Chip tone="outline">Self-reported</Chip></p>}
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ai-health">
        <h2 id="ai-health" className="text-title">AI health</h2>
        <dl className="mt-2 grid gap-x-6 gap-y-1 md:grid-cols-[auto_1fr]">
          <dt className="font-semibold">AI switched on</dt><dd>{m.ai.ai_enabled ? "Yes" : "No: suggestions use the fallback"}</dd>
          <dt className="font-semibold">Calls</dt><dd>{m.ai.calls}</dd>
          <dt className="font-semibold">Spend</dt><dd>US${m.ai.spend_usd.toFixed(2)} of US${m.ai.spend_cap_usd.toFixed(2)} cap</dd>
          <dt className="font-semibold">Fallback rate</dt><dd>{pct(m.ai.fallback_rate)}</dd>
          <dt className="font-semibold">Schema failures</dt><dd>{pct(m.ai.schema_failure_rate)}</dd>
          <dt className="font-semibold">Dropped items</dt><dd>{pct(m.ai.dropped_item_rate)}</dd>
          <dt className="font-semibold">p95 latency</dt><dd>{m.ai.p95_latency_ms == null ? "No calls yet" : `${(m.ai.p95_latency_ms / 1000).toFixed(1)} s`}</dd>
          <dt className="font-semibold">Assistant drafts</dt><dd>{m.ai.assistant_accepted} saved · {m.ai.assistant_discarded} discarded</dd>
        </dl>
      </section>
    </div>
  );
}
