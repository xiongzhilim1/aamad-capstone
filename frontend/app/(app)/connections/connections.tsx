"use client";

import Link from "next/link";
import { Button, Card, Chip, EmptyState, ErrorBanner, LinkButton, PageHeader, QueueSection, SkeletonCards } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { S } from "@/lib/api/types";
import { useToast, useVocab } from "@/lib/app-context";
import { formatDay } from "@/lib/format";
import { useAction, useQuery } from "@/lib/use-query";

/** Activity queue: Needs your reply · Waiting on them · Connected (ux.md §2, ideation J06). */
export function Connections() {
  const inbox = useQuery("requests", () => api.listRequests());
  const connections = useQuery("connections", () => api.listConnections());
  const blocks = useQuery("blocks", () => api.listBlocks());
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
  };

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
      <PageHeader title="Connections" lede="Requests are private. Contact details are shared only when you both choose to." />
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
                  <Card key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-lead">
                        <Link href={`/connections/${c.id}`} className="underline-offset-2 hover:underline">{c.person.display_name}</Link>
                      </h3>
                      <p className="text-meta text-muted">{meta(c.person)} · connected {formatDay(c.connected_at)}</p>
                      <p className="mt-1 text-meta">
                        Contact details: You {c.contact_sharing.mine ? "sharing" : "not yet"} · {c.person.display_name} {c.contact_sharing.theirs ? "sharing" : "not yet"}
                      </p>
                    </div>
                    <LinkButton href={`/connections/${c.id}`}>Open</LinkButton>
                  </Card>
                ))
              )}
            </QueueSection>

            {blocks.data && blocks.data.length > 0 && (
              <QueueSection title="Blocked" count={blocks.data.length} hint="They are not told. Unblocking does not send them anything.">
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
