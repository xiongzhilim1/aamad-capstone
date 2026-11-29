"use client";

import { useState } from "react";
import { TimelineEventCard } from "@/components/cards";
import { EmptyState, ErrorBanner, LinkButton, PageHeader, TabPanel, Tabs, TimelineSkeleton } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { EventCard } from "@/lib/api/types";
import { useSession } from "@/lib/app-context";
import { formatLongDay, formatWeekday, relativeDay } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useQuery } from "@/lib/use-query";

type When = "upcoming" | "past";

/** Days in order: soonest first for upcoming, most recent first for past (ux.md §9.3). */
function groupByDay(events: EventCard[], when: When) {
  const days = new Map<string, EventCard[]>();
  const sign = when === "past" ? -1 : 1;
  for (const e of [...events].sort((a, b) => sign * (Date.parse(a.starts_at) - Date.parse(b.starts_at)))) {
    const key = new Date(e.starts_at).toDateString();
    days.set(key, [...(days.get(key) ?? []), e]);
  }
  return [...days];
}

/** Only admin-approved events are listed (MN-005). */
export function Events() {
  const [when, setWhen] = useState<When>("upcoming");
  const q = useQuery(`events:${when}`, () => api.listEvents(when));
  const { user } = useSession();
  const now = useNow();
  const isOrganiser = user?.roles.includes("organiser");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Events"
        lede="Every event here was approved by the admin. Past events are where you reconnect with people you met."
        action={isOrganiser ? <LinkButton href="/host/events/new">New event</LinkButton> : undefined}
      />
      <div className="mt-4">
        <Tabs look="pill" label="Which events" value={when} onChange={setWhen} tabs={[{ id: "upcoming", label: "Coming up" }, { id: "past", label: "Past" }]} />
        <TabPanel id={when}>
          {q.error ? (
            <ErrorBanner error={q.error} what="load events" onRetry={q.reload} />
          ) : q.loading || !q.data ? (
            <TimelineSkeleton label="Loading events" />
          ) : q.data.length === 0 ? (
            <EmptyState title={when === "upcoming" ? "Nothing coming up yet" : "No past events"}>
              {when === "upcoming" ? "New events appear here once the admin approves them." : "Events you could have attended appear here after they end."}
            </EmptyState>
          ) : (
            <ol className="relative">
              <span aria-hidden className="timeline-rail absolute bottom-2 left-[5px] top-3 w-0.5" />
              {groupByDay(q.data, when).map(([key, events]) => (
                <li key={key} className="relative pb-6 pl-6 md:pl-7">
                  <span aria-hidden className="absolute left-0 top-1.5 size-3 rounded-full border-2 border-paper bg-base-1" />
                  <h2 className="text-lead">
                    {relativeDay(events[0].starts_at, now) ?? formatLongDay(events[0].starts_at, now)}{" "}
                    <span className="font-normal text-muted">{formatWeekday(events[0].starts_at)}</span>
                  </h2>
                  <ul className="mt-3 space-y-3">
                    {events.map((e) => <li key={e.id}><TimelineEventCard event={e} href={`/events/${e.id}`} /></li>)}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </TabPanel>
      </div>
    </div>
  );
}
