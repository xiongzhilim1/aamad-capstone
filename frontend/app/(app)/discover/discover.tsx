"use client";

import Link from "next/link";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CircleCard, PersonCard } from "@/components/cards";
import { Banner, Button, Card, EmptyState, ErrorBanner, PageHeader, Sheet, SkeletonCards, TabPanel, Tabs } from "@/components/ui";
import { api } from "@/lib/api/client";
import { isAbort, toApiError } from "@/lib/api/http";
import type { AiFallback, CircleCard as CircleCardData, PersonCard as PersonCardData, SuggestionItem } from "@/lib/api/types";
import { formatTime } from "@/lib/format";
import { useMedia } from "@/lib/use-media";
import { useQuery } from "@/lib/use-query";
import { countFilters, FilterControls, NO_FILTERS, type Filters, type Kinds } from "./filters";
import { buildEntries, OneAtATime, useDeck } from "./one-at-a-time";

type Mode = "one" | "list";

interface Notice {
  code: AiFallback["code"] | "failed";
  message: string;
  retryAt: string | null;
}

/** Fallback codes after which the Suggest button stays unavailable, with the reason shown. */
const BLOCKING = new Set<Notice["code"]>(["ai_unavailable", "ai_budget_exhausted", "rate_limited"]);

function unavailableReason(notice: Notice): string {
  if (notice.code === "rate_limited") {
    return `${notice.message}${notice.retryAt ? ` Try again at ${formatTime(notice.retryAt)}.` : ""} Filters still work.`;
  }
  if (notice.code === "ai_budget_exhausted") return `${notice.message} Filters still work.`;
  return "Suggestions are unavailable right now. Filters still work.";
}

export function Discover() {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [kinds, setKinds] = useState<Kinds>({ people: true, circles: true });
  const [sheetOpen, setSheetOpen] = useState(false);
  const isPhone = useMedia("(max-width: 767px)");

  // Filter discovery never depends on the AI call (UX-003, MC-005).
  const results = useQuery(`discover:${JSON.stringify(filters)}`, (signal) =>
    api.discover(
      {
        stage: filters.stage.length ? filters.stage : undefined,
        interests: filters.interests.length ? filters.interests : undefined,
        challenges: filters.challenges.length ? filters.challenges : undefined,
        area: filters.area || undefined,
        meeting_mode: filters.meeting_mode || undefined,
        circle_faith_tagged: filters.faithCirclesOnly ? true : undefined,
      },
      { signal },
    ),
  );
  // The Events row and cards: by date, whatever the filters or the suggestions say (MD-039).
  const events = useQuery("events:upcoming", () => api.listEvents("upcoming"));
  const profile = useQuery("me:profile", () => api.getMyProfile());

  // --- AI suggestions: on demand only (MC-001). A suggestion is a proposal; nothing is sent. ---
  const [view, setView] = useState<"filters" | "ai">("filters");
  const [items, setItems] = useState<SuggestionItem[] | null>(null);
  const [running, setRunning] = useState(false);
  const [slow, setSlow] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [announce, setAnnounce] = useState("");
  const controller = useRef<AbortController | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => controller.current?.abort(), []);

  // The rate limit lifts by itself at the time the server gave.
  const retryAt = notice?.code === "rate_limited" ? notice.retryAt : null;
  useEffect(() => {
    if (!retryAt) return;
    const wait = Math.max(0, Date.parse(retryAt) - Date.now());
    const timer = setTimeout(() => setNotice(null), Math.min(wait, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [retryAt]);

  // --- The two views (ux.md §12). Opens on One at a time; the choice is not stored. ---
  const [mode, setMode] = useState<Mode>("one");
  /** What this person did on a card this visit, so both views show it. */
  const [relationships, setRelationships] = useState<Record<string, PersonCardData["relationship"]>>({});
  const [memberships, setMemberships] = useState<Record<string, CircleCardData["my_membership"]>>({});
  const [gone, setGone] = useState<string[]>([]);

  const now = (p: PersonCardData) => (relationships[p.id] ? { ...p, relationship: relationships[p.id] } : p);
  const nowCircle = (c: CircleCardData) => (memberships[c.id] ? { ...c, my_membership: memberships[c.id] } : c);
  const people = kinds.people ? (results.data?.people ?? []).filter((p) => !gone.includes(p.id)) : [];
  const circles = kinds.circles ? results.data?.circles ?? [] : [];
  const shownItems = (items ?? []).filter((i) => (i.kind === "person" ? kinds.people : kinds.circles));
  const showingAi = view === "ai" && items !== null;

  const deck = useDeck(
    buildEntries(
      (showingAi ? shownItems : []).map((i) => ({ ...i, person: i.person && now(i.person), circle: i.circle && nowCircle(i.circle) })),
      people.map(now), circles.map(nowCircle), events.data ?? [],
    ),
    setAnnounce,
  );

  // Next.js keeps this screen mounted but hidden after leaving (see ResetOnHide). Not now is forgotten then, and
  // the next visit opens on One at a time; filters and suggestions stay, as before.
  const { forget } = deck;
  useLayoutEffect(() => () => {
    forget();
    setMode("one");
    setRelationships({});
    setMemberships({});
    setGone([]);
  }, [forget]);

  // "Back to the list" leaves its own button behind, so focus goes to the list's heading.
  const toList = useRef(false);
  useEffect(() => {
    if (mode === "list" && toList.current) resultsHeading.current?.focus();
    toList.current = false;
  }, [mode]);
  const backToList = () => {
    toList.current = true;
    setMode("list");
  };

  const suggest = async () => {
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    setSlow(false);
    setNotice(null);
    setAnnounce("Finding people for you. This can take up to 15 seconds.");
    const slowTimer = setTimeout(() => setSlow(true), 5000);
    try {
      const response = await api.suggest({ signal: abort.signal });
      if (response.status === "ok") {
        setItems(response.items ?? []);
        setView("ai");
        setAnnounce(`Suggestions ready: ${response.items?.length ?? 0} shown.`);
        resultsHeading.current?.focus(); // the list
        deck.suggested(); // the cards
      } else {
        const fallback = response.fallback;
        setNotice({ code: fallback?.code ?? "failed", message: fallback?.message ?? "This didn't work just now. Nothing was lost.", retryAt: fallback?.retry_at ?? null });
        setView("filters");
        setAnnounce("Suggestions are not available. Showing results from your filters.");
      }
    } catch (e) {
      if (isAbort(e)) {
        setAnnounce("Cancelled. Nothing changed.");
      } else {
        setNotice({ code: "failed", message: toApiError(e).message, retryAt: null });
        setView("filters");
        setAnnounce("Suggestions didn't work this time. Showing results from your filters.");
      }
    } finally {
      clearTimeout(slowTimer);
      setRunning(false);
    }
  };

  const changeFilters = (next: Filters) => {
    setFilters(next);
    setView("filters");
    deck.first();
  };
  const changeKinds = (next: Kinds) => {
    setKinds(next);
    deck.first();
  };

  const blocked = (id: string) => {
    if (mode === "one") deck.leave(id);
    setGone((prev) => [...prev, id]);
    setItems((prev) => prev?.filter((i) => i.person?.id !== id) ?? null);
    results.reload();
  };

  const filterCount = countFilters(filters);
  const unavailable = notice && BLOCKING.has(notice.code) ? unavailableReason(notice) : null;
  const noTags = profile.data && !profile.data.interests?.length && !profile.data.challenges?.length && !profile.data.looking_for?.length;

  const onRelationship = useCallback((id: string, next: PersonCardData["relationship"]) => setRelationships((prev) => ({ ...prev, [id]: next })), []);
  const onMembership = useCallback((id: string, next: CircleCardData["my_membership"]) => setMemberships((prev) => ({ ...prev, [id]: next })), []);
  const handlers = { onBlocked: blocked, onRelationship };

  const filterCards = (
    <>
      {people.map((p) => (
        <PersonCard key={`${p.id}:${p.relationship.status}`} person={now(p)} source="From your filters" {...handlers} />
      ))}
      {circles.map((c) => <CircleCard key={`${c.id}:${c.my_membership}`} circle={nowCircle(c)} source="From your filters" onMembership={onMembership} />)}
    </>
  );
  const aiCards = shownItems.map((item) =>
    item.kind === "person" && item.person ? (
      <PersonCard key={item.person.id} person={now(item.person)} reason={item.reason} citedFields={item.cited_fields} {...handlers} />
    ) : item.circle ? (
      <CircleCard key={item.circle.id} circle={nowCircle(item.circle)} reason={item.reason} citedFields={item.cited_fields} onMembership={onMembership} />
    ) : null,
  );
  const grid = "grid gap-3 md:grid-cols-2";
  const controls = <FilterControls filters={filters} onChange={changeFilters} kinds={kinds} onKinds={changeKinds} />;

  const listView = (
    <>
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="results-heading" ref={resultsHeading} tabIndex={-1} className="text-lead">People and circles</h2>
        <p className="text-meta text-muted">
          {running ? "AI is looking…" : showingAi ? "Suggested by AI · you decide who to contact" : "From your filters"}
        </p>
      </div>
      {showingAi && !running && (
        <Button variant="quiet" onClick={() => setView("filters")} className="-ml-2">Back to filter results</Button>
      )}

      <div className="mt-3 space-y-3">
        {running ? (
          <>
            <SkeletonCards count={3} label="Finding suggestions" />
            {/* QA-004: stale results keep full text contrast; the dashed frame, not opacity, marks them as earlier. */}
            <section aria-labelledby="earlier-heading" aria-busy="true" className="rounded-card border border-dashed border-line-strong p-3">
              <h3 id="earlier-heading" className="text-body font-semibold text-muted">Earlier results</h3>
              <div className={`${grid} mt-2`}>{showingAi ? aiCards : filterCards}</div>
            </section>
          </>
        ) : showingAi ? (
          shownItems.length ? (
            <div className={grid}>{aiCards}</div>
          ) : (
            <EmptyState title="Nothing to show with these choices" action={<Button onClick={() => setKinds({ people: true, circles: true })}>Show people and circles</Button>}>
              The suggestions are hidden by the Show setting.
            </EmptyState>
          )
        ) : results.error ? (
          <ErrorBanner error={results.error} what="load people and circles" onRetry={results.reload} />
        ) : results.loading ? (
          <SkeletonCards count={4} label="Loading people and circles" />
        ) : people.length + circles.length === 0 ? (
          <EmptyState
            title={filterCount ? "No one matches all these filters yet" : "No one is listed yet"}
            action={filterCount ? <Button onClick={() => changeFilters(NO_FILTERS)}>Clear all filters</Button> : undefined}
          >
            {filterCount
              ? `${filterCount} ${filterCount === 1 ? "filter is" : "filters are"} on. Try removing one${unavailable ? "." : ", or ask for suggestions."}`
              : "People appear here once they choose to be listed."}
          </EmptyState>
        ) : (
          <div className={grid}>{filterCards}</div>
        )}
      </div>
    </>
  );

  // Why there is no person or circle card, if there is none.
  const showAll = <Button onClick={() => changeKinds({ people: true, circles: true })}>Show people and circles</Button>;
  const found = (results.data?.people.length ?? 0) + (results.data?.circles.length ?? 0) > 0;
  const noCards = deck.entries.every((e) => e.kind === "event");
  const empty = !noCards || !results.data ? null
    : found && !(kinds.people && kinds.circles)
      ? { title: "Nothing to show with these choices", text: "People or circles are hidden by the Show setting.", action: showAll }
      : filterCount
        ? {
            title: "No one matches all these filters yet",
            text: `${filterCount} ${filterCount === 1 ? "filter is" : "filters are"} on. Try removing one${unavailable ? "." : ", or ask for suggestions."}`,
            action: <Button onClick={() => changeFilters(NO_FILTERS)}>Clear all filters</Button>,
          }
        : { title: "No one is listed yet", text: "People appear here once they choose to be listed.", action: <Button onClick={backToList}>Back to the list</Button> };

  return (
    <>
      <PageHeader
        title="Who would you like to meet?"
        lede="Only people who chose to be listed appear here. Nothing is sent until you press a button."
      />

      <div className="mt-4">
        <Tabs look="pill" label="How to browse" value={mode} onChange={setMode} tabs={[{ id: "one", label: "One at a time" }, { id: "list", label: "List" }]} />
      </div>
      <TabPanel id={mode}>
        <div className="lg:grid lg:grid-cols-[17.5rem_1fr] lg:items-start lg:gap-6">
          {/* Filters: a sheet on phones, a row on tablets, a side panel on laptops. */}
          {isPhone ? (
            <>
              <Button onClick={() => setSheetOpen(true)}>
                <SlidersHorizontal aria-hidden size={18} />
                Filters ({filterCount})
              </Button>
              <Sheet
                open={sheetOpen}
                onClose={() => setSheetOpen(false)}
                title="Filters"
                footer={<Button onClick={() => setSheetOpen(false)}>Show {people.length + circles.length} results</Button>}
              >
                {controls}
              </Sheet>
            </>
          ) : (
            <Card className="lg:sticky lg:top-4">
              <section aria-labelledby="filters-heading">
                <h2 id="filters-heading" className="mb-3 text-lead">Filters</h2>
                {controls}
              </section>
            </Card>
          )}

          <section aria-labelledby="results-heading" className="mt-4 min-w-0 lg:mt-0">
            {/* The one accent-filled action. Sticky above the tab bar on phones. */}
            <div className="z-20 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:border-t max-md:border-line max-md:bg-paper max-md:px-4 max-md:py-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <Button
                  variant="primary"
                  onClick={suggest}
                  disabled={running || !!unavailable}
                  aria-describedby={unavailable ? "suggest-reason" : undefined}
                  className="max-md:w-full"
                >
                  <Sparkles aria-hidden size={18} />
                  {running ? "Finding people for you…" : showingAi ? "Suggest again" : "Suggest people and circles for me"}
                </Button>
                {running && <Button variant="quiet" onClick={() => controller.current?.abort()} className="max-md:hidden">Cancel</Button>}
                {notice?.code === "ai_unavailable" && <Button variant="quiet" onClick={() => setNotice(null)} className="max-md:hidden">Check again</Button>}
              </div>
              {/* Unavailable is never just greyed out: the reason is always in words. */}
              {unavailable && <p id="suggest-reason" className="mt-1.5 text-meta text-ink">{unavailable}</p>}
            </div>

            <p aria-live="polite" className="sr-only">{announce}</p>

            <div className="mt-4 space-y-3 max-md:mt-3">
              {notice?.code === "ai_unavailable" && (
                <Banner tone="warning" title="Suggestions are unavailable right now."
                  action={<Button onClick={() => setNotice(null)} className="md:hidden">Check again</Button>}>
                  You can still browse and filter everyone who chose to be listed.
                </Banner>
              )}
              {notice?.code === "ai_budget_exhausted" && (
                <Banner tone="warning" title="Suggestions are switched off.">{notice.message} You can still browse and filter everyone who chose to be listed.</Banner>
              )}
              {notice?.code === "rate_limited" && (
                // Phones: the reason already sits under the fixed Suggest bar (H-007), so the banner would repeat it.
                <Banner tone="warning" title="That's the limit for this hour." className="max-md:hidden">{unavailableReason(notice)}</Banner>
              )}
              {(notice?.code === "ai_timeout" || notice?.code === "failed") && (
                <Banner tone="warning" title="Suggestions didn't work this time.">
                  {notice.message} Here are the results from your filters instead. You can try again.
                </Banner>
              )}
              {notice?.code === "no_candidates" && <Banner tone="info" title="No suggestions yet.">{notice.message}</Banner>}
              {noTags && !running && (
                <Banner tone="info" live={false} title="Add a few interests so suggestions can find good matches."
                  action={<Link href="/me/profile#assistant" className="inline-flex min-h-11 items-center underline underline-offset-2">Go to the profile assistant</Link>}>
                  Suggestions use what you list on your profile.
                </Banner>
              )}
              {running && (
                <Banner tone="info" title="Finding people for you…"
                  action={<Button onClick={() => controller.current?.abort()} className="md:hidden">Cancel</Button>}>
                  {slow ? "Still looking. This can take up to 15 seconds." : "The filters still work while you wait."}
                </Banner>
              )}
            </div>

            {mode === "one" ? (
              <>
                <h2 id="results-heading" className="sr-only">One at a time</h2>
                <OneAtATime
                  deck={deck} kinds={kinds} loading={results.loading} error={results.error} onRetry={results.reload}
                  events={events} empty={empty} onBackToList={backToList} onMembership={onMembership} {...handlers}
                />
              </>
            ) : listView}
            {/* Room for the sticky Suggest bar on phones. */}
            <div aria-hidden className="h-20 md:hidden" />
          </section>
        </div>
      </TabPanel>
    </>
  );
}
