"use client";

import Link from "next/link";
import { EventCard } from "@/components/cards";
import { Card, EmptyState, ErrorBanner, LinkButton, PageHeader, SkeletonCards } from "@/components/ui";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/app-context";
import { plural } from "@/lib/format";
import { useQuery } from "@/lib/use-query";

/** Role tools for organisers, co-hosts and circle facilitators (ux.md §2, J01). */
export function HostHome() {
  const { user } = useSession();
  const events = useQuery("events:mine", () => api.listMyEvents());
  const circles = useQuery("circles:mine", () => api.listCircles({ mine: true }));
  const facilitated = circles.data?.filter((c) => c.i_am_facilitator) ?? [];
  const isOrganiser = user?.roles.includes("organiser");

  return (
    <>
      <PageHeader title="Host tools" lede="Events you run or co-host, and circles you facilitate." />
      <div className="mt-5 space-y-8">
        <section aria-labelledby="my-events">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="my-events" className="text-title">Your events</h2>
            {isOrganiser && <LinkButton href="/host/events/new" variant="primary">New event</LinkButton>}
          </div>
          <p className="text-meta text-muted">Drafts and submitted events are visible only to you, your co-hosts and the admin until approved.</p>
          <div className="mt-3">
            {events.error ? <ErrorBanner error={events.error} what="load your events" onRetry={events.reload} />
              : events.loading || !events.data ? <SkeletonCards count={2} label="Loading your events" />
              : events.data.length === 0 ? (
                <EmptyState title="No events yet" action={isOrganiser ? <LinkButton href="/host/events/new">Draft an event</LinkButton> : undefined}>
                  {isOrganiser ? "Draft one; the admin approves it before anyone else sees it." : "Events you co-host appear here."}
                </EmptyState>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {events.data.map((e) => <EventCard key={e.id} event={e} href={`/host/events/${e.id}`} showState />)}
                </div>
              )}
          </div>
        </section>
        <section aria-labelledby="my-circles">
          <h2 id="my-circles" className="text-title">Circles you facilitate</h2>
          <div className="mt-3">
            {circles.error ? <ErrorBanner error={circles.error} what="load your circles" onRetry={circles.reload} />
              : circles.loading ? <SkeletonCards count={1} label="Loading circles" />
              : facilitated.length === 0 ? <p className="text-muted">You don&apos;t facilitate a circle.</p>
              : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {facilitated.map((c) => (
                    <li key={c.id}>
                      <Card>
                        <h3 className="text-lead"><Link href={`/circles/${c.id}`} className="underline-offset-2 hover:underline">{c.name}</Link></h3>
                        <p className="text-meta text-muted">{plural(c.member_count ?? 0, "member")} · {c.admission_policy === "open" ? "open to join" : "you approve requests"}</p>
                        <LinkButton href={`/circles/${c.id}`} className="mt-2">Applicants and settings</LinkButton>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </section>
      </div>
    </>
  );
}
