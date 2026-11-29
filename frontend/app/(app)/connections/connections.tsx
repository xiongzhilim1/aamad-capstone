"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Chapter } from "@/components/journal";
import { Button, Card, Chip, EmptyState, ErrorBanner, LinkButton, PageHeader, QueueSection, SkeletonCards } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { S } from "@/lib/api/types";
import { useToast, useVocab } from "@/lib/app-context";
import { formatDay } from "@/lib/format";
import { takeFocusRequest } from "@/lib/focus-after";
import { ResetOnHide } from "@/lib/reset-on-hide";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";
import { ExportJournal, PastConnections, Reflection } from "./sections";

/** Activity queue (ux.md §2, ideation J06) and relationship journal (§10.2). */
export function Connections() {
  return <ResetOnHide><ConnectionsPage /></ResetOnHide>;
}

function ConnectionsPage() {
  const now = useNow();
  const inbox = useQuery("requests", () => api.listRequests());
  const connections = useQuery("connections", () => api.listConnections());
  const blocks = useQuery("blocks", () => api.listBlocks());
  const past = useQuery("past", () => api.listPastConnections());
  const action = useAction();
  const toast = useToast();
  const { label } = useVocab();

  const act = async (name: string, run: () => Promise<unknown>, message: string) => {
    const ok = await action.run(name, async () => (await run(), true));
    if (!ok) return;
    toast(message);
    inbox.reload();
    connections.reload();
    blocks.reload();
    past.reload();
  };

  // After ending a connection, focus lands here (ux.md §10.5).
  useEffect(() => takeFocusRequest("connections-title"), []);
  const ready = !!inbox.data && !!connections.data && !!blocks.data;
  useEffect(() => {
    // "Unblock to see them again" on a person page.
    if (ready && window.location.hash === "#blocked") document.getElementById("blocked")?.focus();
  }, [ready]);

  // Nothing to export, as far as this page can tell; the server has the last word (409 nothing_to_export).
  const blocked = new Set(blocks.data?.map((b) => b.person.id));
  const nothingWritten = !!past.data && past.data.length === 0 && !!connections.data?.every((c) =>
    blocked.has(c.person.id) || (c.journal.notes + c.journal.open_items + c.journal.done_items === 0 && !c.follow_ups.some((f) => f.reported_by_me)));

  const error = inbox.error ?? connections.error;
  const loading = inbox.loading || connections.loading;
  const meta = (p: S["PersonCard"]) => [label(p.stage), p.area && label(p.area)].filter(Boolean).join(" · ");

  const row = (r: S["ConnectionRequest"], actions: React.ReactNode, note: string) => (
    <Card key={r.id} className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-lead">{r.person.display_name}</h3>
        <p className="text-meta text-muted">{meta(r.person)} · {note} {formatDay(r.created_at)}</p>
        {r.person.summary && <p className="mt-1 break-words">{r.person.summary}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </Card>
  );

  return (
    <>
      <PageHeader title="Connections" headingId="connections-title" lede="Requests are private. Contact details are shared only when you both choose to." />
      <div className="mt-5 max-w-3xl space-y-8">
        {error && <ErrorBanner error={error} what="load your connections" onRetry={() => { inbox.reload(); connections.reload(); }} />}
        {action.error && <ErrorBanner error={action.error} what="do that" />}
        {loading && <SkeletonCards count={3} label="Loading connections" />}
        {inbox.data && connections.data && (
          <>
            <QueueSection title="Needs your reply" count={inbox.data.incoming.length} hint="Only you see these. Declining is private; they are not told.">
              {inbox.data.incoming.length === 0 ? (
                <p className="text-muted">Nothing waiting for you.</p>
              ) : (
                inbox.data.incoming.map((r) =>
                  row(r, (
                    <>
                      <Button onClick={() => act(`a${r.id}`, () => api.acceptRequest(r.id), `You and ${r.person.display_name} are connected. No contact details are shared yet.`)} busy={action.pending === `a${r.id}`}>Accept</Button>
                      <Button variant="quiet" onClick={() => act(`d${r.id}`, () => api.declineRequest(r.id), "Declined. They won't be told.")} busy={action.pending === `d${r.id}`}>Decline</Button>
                    </>
                  ), "asked"),
                )
              )}
            </QueueSection>

            <QueueSection title="Waiting on them" count={inbox.data.outgoing.length}>
              {inbox.data.outgoing.length === 0 ? (
                <p className="text-muted">No requests waiting. <Link href="/discover" className="underline underline-offset-2">Find people in Discover</Link>.</p>
              ) : (
                inbox.data.outgoing.map((r) =>
                  row(r, (
                    <>
                      <Chip>Requested</Chip>
                      <Button variant="quiet" onClick={() => act(`w${r.id}`, () => api.withdrawRequest(r.id), `Request withdrawn. ${r.person.display_name} will no longer see it.`)} busy={action.pending === `w${r.id}`}>Withdraw</Button>
                    </>
                  ), "sent"),
                )
              )}
            </QueueSection>

            <QueueSection title="Connected" count={connections.data.length}>
              {connections.data.length === 0 ? (
                <EmptyState title="No connections yet" action={<LinkButton href="/discover">Go to Discover</LinkButton>}>
                  When someone accepts your request, or you accept theirs, they appear here.
                </EmptyState>
              ) : (
                connections.data.map((c) => (
                  <Chapter key={c.id} connection={c} now={now} blockedByMe={!!blocks.data?.some((b) => b.person.id === c.person.id)} />
                ))
              )}
            </QueueSection>

            {past.error && <ErrorBanner error={past.error} what="load your past connections" onRetry={past.reload} />}
            {past.data && <PastConnections entries={past.data} onChange={past.setData} />}
            <Reflection key={`${connections.data.length}:${blocks.data?.length}`} />
            <ExportJournal empty={nothingWritten} />

            {blocks.data && blocks.data.length > 0 && (
              <QueueSection title="Blocked" headingId="blocked" count={blocks.data.length} hint="They are not told. Unblocking does not send them anything.">
                {blocks.data.map((b) => (
                  <Card key={b.person.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p><span className="font-semibold">{b.person.display_name}</span> <span className="text-meta text-muted">blocked {formatDay(b.created_at)}</span></p>
                    <Button variant="quiet" onClick={() => act(`u${b.person.id}`, () => api.deleteBlock(b.person.id), `${b.person.display_name} is unblocked.`)} busy={action.pending === `u${b.person.id}`}>Unblock</Button>
                  </Card>
                ))}
              </QueueSection>
            )}
          </>
        )}
      </div>
    </>
  );
}
