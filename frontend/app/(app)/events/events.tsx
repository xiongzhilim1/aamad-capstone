"use client";

import { useState } from "react";
import { EventCard } from "@/components/cards";
import { EmptyState, ErrorBanner, LinkButton, PageHeader, SkeletonCards, TabPanel, Tabs } from "@/components/ui";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/app-context";
import { useQuery } from "@/lib/use-query";

/** Only admin-approved events are listed (MN-005). */
export function Events() {
  const [when, setWhen] = useState<"upcoming" | "past">("upcoming");
  const q = useQuery(`events:${when}`, () => api.listEvents(when));
  const { user } = useSession();
  const isOrganiser = user?.roles.includes("organiser");

  return (
    <>
      <PageHeader
        title="Events"
        lede="Every event here was approved by the admin. Past events are where you reconnect with people you met."
        action={isOrganiser ? <LinkButton href="/host/events/new">New event</LinkButton> : undefined}
      />
      <div className="mt-4">
        <Tabs label="Which events" value={when} onChange={setWhen} tabs={[{ id: "upcoming", label: "Coming up" }, { id: "past", label: "Past" }]} />
        <TabPanel id={when}>
          {q.error ? (
            <ErrorBanner error={q.error} what="load events" onRetry={q.reload} />
          ) : q.loading || !q.data ? (
            <SkeletonCards count={3} label="Loading events" />
          ) : q.data.length === 0 ? (
            <EmptyState title={when === "upcoming" ? "Nothing coming up yet" : "No past events"}>
              {when === "upcoming" ? "New events appear here once the admin approves them." : "Events you could have attended appear here after they end."}
            </EmptyState>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {q.data.map((e) => <EventCard key={e.id} event={e} href={`/events/${e.id}`} />)}
            </div>
          )}
        </TabPanel>
      </div>
    </>
  );
}
