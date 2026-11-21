"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { CircleCard } from "@/components/cards";
import { Button, EmptyState, ErrorBanner, FilterChip, LinkButton, PageHeader, SkeletonCards } from "@/components/ui";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/app-context";
import { useQuery } from "@/lib/use-query";

type Show = "all" | "mine" | "faith" | "community";

/**
 * Circle list. "Community circles" are browse-only circles for people who share a background
 * (newer than ux.md; see frontend.md). They are found here and never in AI suggestions.
 */
export function Circles() {
  const { user } = useSession();
  const isAdmin = !!user?.roles.includes("admin");
  const [show, setShow] = useState<Show>("all");
  const query =
    show === "mine" ? { mine: true } : show === "faith" ? { faith_tagged: true } : show === "community" ? { community_tagged: true } : {};
  const q = useQuery(`circles:${show}`, () => api.listCircles(query));

  const chip = (value: Show, text: string) => (
    <FilterChip pressed={show === value} onChange={() => setShow(value)}>{text}</FilterChip>
  );

  return (
    <>
      <PageHeader
        title="Circles"
        lede="Small groups that keep meeting. Joining a circle never adds anything to your profile."
        // Admin only (ux.md §2, UX-017): an admin tool on its object, marked by the Admin shield, never the accent.
        action={isAdmin ? (
          <LinkButton href="/circles/new"><ShieldCheck aria-hidden size={18} />New circle</LinkButton>
        ) : undefined}
      />
      <fieldset className="mt-4">
        <legend className="font-semibold">Show</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {chip("all", "All circles")}
          {chip("mine", "My circles")}
          {chip("community", "Community circles")}
          {chip("faith", "Faith-centred circles")}
        </div>
        {show === "community" && (
          <p className="mt-2 max-w-2xl text-meta text-muted">
            Circles for people who share a background, such as where they grew up. Anyone who feels at home is welcome. These are
            only found by browsing; they are never used in suggestions.
          </p>
        )}
      </fieldset>
      <div className="mt-5">
        {q.error ? (
          <ErrorBanner error={q.error} what="load circles" onRetry={q.reload} />
        ) : q.loading || !q.data ? (
          <SkeletonCards count={3} label="Loading circles" />
        ) : q.data.length === 0 ? (
          <EmptyState title={show === "mine" ? "You're not in a circle yet" : "No circles here yet"}
            action={show !== "all" ? <Button onClick={() => setShow("all")}>Show all circles</Button> : undefined}>
            {show === "mine" ? "Join one from the full list." : "Try another filter."}
          </EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {q.data.map((c) => <CircleCard key={`${c.id}:${c.my_membership}`} circle={c} />)}
          </div>
        )}
      </div>
    </>
  );
}
