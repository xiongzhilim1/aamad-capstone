"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { PersonCard } from "@/components/cards";
import {
  Banner, Button, Card, ConfirmDialog, ConsequenceSummary, ErrorBanner, Field, NotFoundPanel, Select, SkeletonCards, TextInput,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { Connection, S } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { formatDay } from "@/lib/format";
import { ResetOnHide } from "@/lib/reset-on-hide";
import { useAction, useQuery } from "@/lib/use-query";
import { EndConnection } from "./end-connection";
import { Journal, useJournal } from "./journal";

export function ConnectionDetail() {
  return <ResetOnHide><ConnectionPage /></ResetOnHide>;
}

function ConnectionPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`connection:${id}`, () => api.getConnection(id));
  return (
    <div className="max-w-3xl lg:max-w-5xl">
      <Link href="/connections" className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
        <ArrowLeft aria-hidden size={18} /> Connections
      </Link>
      <div className="mt-2 space-y-6">
        {q.error?.notFound ? (
          <NotFoundPanel backHref="/connections" backLabel="Back to Connections" />
        ) : q.error && !q.data ? (
          <ErrorBanner error={q.error} what="load this connection" onRetry={q.reload} />
        ) : q.loading || !q.data ? (
          <SkeletonCards count={2} label="Loading connection" />
        ) : (
          <Loaded connection={q.data} onChange={q.setData} onReload={q.reload} />
        )}
      </div>
    </div>
  );
}

/** ux.md §10.3: reading order is the phone order; from lg the first three sections are the left column. */
function Loaded({ connection, onChange, onReload }: { connection: Connection; onChange: (c: Connection) => void; onReload: () => void }) {
  const journal = useJournal(connection.id);
  const [checkIns, setCheckIns] = useState(0);
  const name = connection.person.display_name;
  return (
    <>
      <h1 className="text-h1 break-words">You and {name}</h1>
      <p className="-mt-4 text-muted">Connected since {formatDay(connection.connected_at)}.</p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Journal connectionId={connection.id} name={name} journal={journal} checkInVersion={checkIns} />
        </div>
        <div className="min-w-0 space-y-6">
          <PersonCard person={connection.person} headingLevel={2} onBlocked={() => { journal.reload(); onReload(); }} />
          <ContactSharing connection={connection} onChange={onChange} />
          <FollowUps connection={connection} onChange={(c) => { onChange(c); setCheckIns((n) => n + 1); }} />
        </div>
      </div>
      <EndConnection connectionId={connection.id} name={name} journal={journal} />
    </>
  );
}

/** UX-007: consequence summary plus the state of both sides. */
function ContactSharing({ connection, onChange }: { connection: Connection; onChange: (c: Connection) => void }) {
  const action = useAction();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const name = connection.person.display_name;
  const { mine, theirs } = connection.contact_sharing;

  const set = async (share: boolean) => {
    const next = await action.run("share", () => api.putContactShare(connection.id, share));
    if (!next) return;
    setConfirm(false);
    onChange(next);
    toast(share
      ? next.contact_sharing.theirs ? `You and ${name} can now see each other's contact details.` : `You're sharing. ${name} hasn't turned sharing on yet, so neither of you sees details.`
      : "You stopped sharing. Your details are hidden from now on.");
  };
  const contact = connection.their_contact;

  return (
    <Card>
      <section aria-labelledby="sharing" className="space-y-3">
        <h2 id="sharing" className="text-title">Share contact details</h2>
        <p className="font-semibold" role="status">
          You: {mine ? "sharing" : "not yet"} · {name}: {theirs ? "sharing" : "not yet"}
        </p>
        <ConsequenceSummary
          items={[
            "Both of you must turn this on. Until then, neither of you sees the other's details.",
            "Once seen, details can't be unseen. Turning it off hides them from then on, but copies already made can't be recalled.",
            "Your details are the ones on your profile.",
          ]}
        />
        {contact ? (
          <dl className="grid gap-1 rounded-card border border-line bg-tint p-3 md:grid-cols-[auto_1fr] md:gap-x-4">
            <dt className="font-semibold">Email</dt><dd className="break-words">{contact.email ?? "Not given"}</dd>
            <dt className="font-semibold">Phone</dt><dd className="break-words">{contact.phone ?? "Not given"}</dd>
            <dt className="font-semibold">Other</dt><dd className="break-words">{contact.other ?? "Not given"}</dd>
          </dl>
        ) : (
          mine && !theirs && <p className="text-muted">Waiting for {name}. Neither of you sees details yet.</p>
        )}
        {action.error && <ErrorBanner error={action.error} what="change sharing" />}
        {mine ? (
          <Button variant="danger" onClick={() => setConfirm(true)}>Stop sharing my details</Button>
        ) : (
          <Button onClick={() => set(true)} busy={action.pending === "share"}>Share my contact details</Button>
        )}
        <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => set(false)} title="Stop sharing your details?"
          confirmLabel="Stop sharing" busy={action.pending === "share"}>
          <p>{name} won&apos;t see your details from now on. Anything already copied can&apos;t be recalled.</p>
        </ConfirmDialog>
      </section>
    </Card>
  );
}

/** US-021: self-report only; no conversation content. */
function FollowUps({ connection, onChange }: { connection: Connection; onChange: (c: Connection) => void }) {
  return (
    <Card>
      <section aria-labelledby="followups" className="space-y-4">
        <div>
          <h2 id="followups" className="text-title">Did you catch up?</h2>
          <p className="text-muted">Optional, and self-reported. It only counts towards anonymous totals. No conversation details are asked for.</p>
        </div>
        {connection.follow_ups.map((f) => (
          <FollowUpForm key={`${f.number}:${f.reported_by_me}:${f.met}`} connectionId={connection.id} followUp={f} onChange={onChange} />
        ))}
      </section>
    </Card>
  );
}

function FollowUpForm({ connectionId, followUp, onChange }: { connectionId: string; followUp: S["FollowUp"]; onChange: (c: Connection) => void }) {
  const action = useAction();
  const toast = useToast();
  const [met, setMet] = useState<"" | "yes" | "no">(followUp.reported_by_me && followUp.met !== null ? (followUp.met ? "yes" : "no") : "");
  const [start, setStart] = useState(followUp.period_start ?? "");
  const [end, setEnd] = useState(followUp.period_end ?? "");
  const [useful, setUseful] = useState(followUp.usefulness ? String(followUp.usefulness) : "");
  const title = followUp.number === 1 ? "First catch-up" : "Second catch-up";

  const save = async () => {
    const next = await action.run("save", () =>
      api.putFollowUp(connectionId, followUp.number, {
        met: met === "yes", period_start: start || null, period_end: end || null,
        usefulness: met === "yes" && useful ? Number(useful) : null,
      }),
    );
    if (!next) return;
    toast(`${title} saved.`);
    onChange(next);
  };

  return (
    <fieldset className="rounded-card border border-line p-3">
      <legend className="px-1 font-semibold">{title}</legend>
      <p className="text-meta text-muted">
        {followUp.reported_by_me ? `You reported: ${followUp.met ? "met" : "did not meet"}.` : "No report from you yet."}
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-1">
        <Field label="Did you meet?">
          {(p) => (
            <Select {...p} value={met} onChange={(e) => setMet(e.target.value as typeof met)}>
              <option value="">Choose</option>
              <option value="yes">Yes, we met</option>
              <option value="no">No, not yet</option>
            </Select>
          )}
        </Field>
        {met === "yes" && (
          <Field label="How useful was it?" optional>
            {(p) => (
              <Select {...p} value={useful} onChange={(e) => setUseful(e.target.value)}>
                <option value="">Prefer not to say</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} of 5</option>)}
              </Select>
            )}
          </Field>
        )}
        <Field label="Between" optional error={action.error?.fieldMessage("period_start")}>
          {(p) => <TextInput {...p} type="date" value={start} onChange={(e) => setStart(e.target.value)} />}
        </Field>
        <Field label="And" optional error={action.error?.fieldMessage("period_end")}>
          {(p) => <TextInput {...p} type="date" value={end} onChange={(e) => setEnd(e.target.value)} />}
        </Field>
      </div>
      {action.error && !action.error.fields.length && <div className="mt-3"><Banner tone="error">{action.error.message} Your answers are still here.</Banner></div>}
      <Button className="mt-3" onClick={save} disabled={!met} busy={action.pending === "save"}>Save {title.toLowerCase()}</Button>
    </fieldset>
  );
}
