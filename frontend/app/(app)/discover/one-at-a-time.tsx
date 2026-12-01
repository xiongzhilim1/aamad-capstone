"use client";

import { ArrowLeft, ArrowRight, ChevronDown, Info, Sparkles } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { Avatar } from "@/components/avatar";
import type { CircleHandlers, PersonHandlers } from "@/components/card-actions";
import { ACTIONS, CLEAR_OF_BARS, IntroCard, LETTER, type IntroEntry } from "@/components/intro-card";
import { Button, cx, EmptyState, ErrorBanner, SkeletonCards } from "@/components/ui";
import type { ApiError } from "@/lib/api/http";
import type { CircleCard, EventCard, PersonCard, SuggestionItem } from "@/lib/api/types";
import { avatarSrc } from "@/lib/avatars";

/**
 * Suggested people and circles first, in the order they came; then the other people and the other
 * circles in the list's order; then events by date. Suggest never moves an event (MD-039).
 */
export function buildEntries(items: SuggestionItem[], people: PersonCard[], circles: CircleCard[], events: EventCard[]): IntroEntry[] {
  const person = (p: PersonCard, item?: SuggestionItem): IntroEntry =>
    ({ key: p.id, kind: "person", name: p.display_name, person: p, reason: item?.reason, citedFields: item?.cited_fields });
  const circle = (c: CircleCard, item?: SuggestionItem): IntroEntry =>
    ({ key: c.id, kind: "circle", name: c.name, circle: c, reason: item?.reason, citedFields: item?.cited_fields });
  const all = [
    ...items.flatMap((i) => (i.kind === "person" && i.person ? [person(i.person, i)] : i.circle ? [circle(i.circle, i)] : [])),
    ...people.map((p) => person(p)),
    ...circles.map((c) => circle(c)),
    ...[...events].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
      .map((e): IntroEntry => ({ key: e.id, kind: "event", name: e.title, event: e })),
  ];
  const seen = new Set<string>();
  return all.filter((e) => !seen.has(e.key) && seen.add(e.key));
}

const isSuggested = (e: IntroEntry) => e.kind !== "event" && e.reason !== undefined;
const END = "end";

/**
 * Where the person is, and what they set aside. Only ever in memory: "Not now" is never sent or stored
 * (MN-024). It lives above the two views, so switching keeps it.
 */
export function useDeck(entries: IntroEntry[], announce: (text: string) => void) {
  /** The card on screen by key; null is the first one. */
  const [at, setAt] = useState<string | null>(null);
  const [aside, setAside] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // Focus follows a move, not a render: going back to this screen must not take focus.
  const done = useRef(0);
  useEffect(() => {
    if (tick === done.current) return;
    done.current = tick;
    heading.current?.focus();
  }, [tick]);

  const active = entries.filter((e) => !aside.includes(e.key));
  const current = at === END ? undefined : active.find((e) => e.key === at) ?? active[0];
  const index = current ? active.indexOf(current) : active.length;

  const show = (key: string, nowAside = aside, without?: string) => {
    const rest = entries.filter((e) => !nowAside.includes(e.key) && e.key !== without);
    const i = rest.findIndex((e) => e.key === key);
    setAside(nowAside);
    setAt(i < 0 ? END : key);
    setTick((t) => t + 1);
    announce(i < 0 ? "That's everyone for now." : `${rest[i].name}, ${i + 1} of ${rest.length}`);
  };

  return {
    entries, active, current, index, heading,
    asideCount: entries.length - active.length,
    isAside: (key: string) => aside.includes(key),
    next: () => show(active[index + 1]?.key ?? END),
    previous: () => active[index - 1] && show(active[index - 1].key),
    notNow: () => current && show(active[index + 1]?.key ?? END, [...aside, current.key]),
    choose: (key: string) => show(key, aside.filter((k) => k !== key)),
    startAgain: () => active[0] && show(active[0].key),
    bringBack: () => {
      const first = entries.find((e) => aside.includes(e.key));
      if (first) show(first.key, aside.filter((k) => !entries.some((e) => e.key === k)));
    },
    /** Before a card leaves for good (blocked): the one after it shows. */
    leave: (key: string) => {
      const i = active.findIndex((e) => e.key === key);
      show(active[i + 1]?.key ?? END, aside, key);
    },
    first: useCallback(() => setAt(null), []),
    /** New suggestions: back to the first card, unless a dialog is open on this one. */
    suggested: useCallback(() => {
      if (heading.current && document.querySelector("dialog[open]")) return setAt(heading.current.dataset.entry ?? null);
      setAt(null);
      setTick((t) => t + 1);
    }, []),
    forget: useCallback(() => setAside([]), []),
  };
}
export type Deck = ReturnType<typeof useDeck>;

function sourceLine(e: IntroEntry) {
  if (e.kind === "event") return "From the events list · not from AI";
  return isSuggested(e) ? "Suggested by AI · you decide who to contact" : "From your filters";
}

// --- rows (§12.4) ---

const ABOUT = {
  people: "One to one. Ask to connect; nothing is shared until you both agree.",
  circles: "Small groups that keep meeting. Join or ask to join.",
  events: "Gatherings the admin has approved. Registering isn't a booking.",
};

function Row({ title, kind, entries, deck, note, children }: {
  title: string; kind: keyof typeof ABOUT; entries: IntroEntry[]; deck: Deck; note?: string; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} className="mt-4">
      <div className="flex flex-wrap items-center gap-x-2">
        <h3 id={`${id}-title`} className="text-lead">{title} <span className="font-normal text-muted">{entries.length}</span></h3>
        <button type="button" aria-expanded={open} aria-controls={`${id}-about`} onClick={() => setOpen(!open)}
          className={cx("inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-meta text-muted underline underline-offset-2 hover:bg-tint", CLEAR_OF_BARS)}>
          <Info aria-hidden size={16} />
          About {kind}
        </button>
      </div>
      <p id={`${id}-about`} hidden={!open} className="mb-2">{ABOUT[kind]}</p>
      {note && <p className="mb-2 text-meta text-muted">{note}</p>}
      {children}
      {entries.length > 0 && (
        // relative: a screen-reader-only label must scroll with its chip, not widen the page.
        <ul className="relative -mx-1 flex gap-2 p-1 max-md:overflow-x-auto md:flex-wrap">
          {entries.map((e) => {
            const here = e.key === deck.current?.key;
            return (
              <li key={e.key} className="flex-none">
                <button type="button" aria-current={here || undefined} onClick={() => deck.choose(e.key)}
                  className={cx("inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-chip border py-1 pl-1.5 pr-3.5 text-body", CLEAR_OF_BARS,
                    here ? "border-base-1 bg-base-1 text-on-base-1" : "border-line-strong bg-surface hover:bg-tint")}>
                  <Avatar id={e.key} name={e.name} avatar={e.kind === "person" ? e.person.avatar : null} size="chip" />
                  {e.name}
                  {isSuggested(e) && <><Sparkles aria-hidden size={14} /><span className="sr-only">Suggested by AI</span></>}
                  {deck.isAside(e.key) && <span className={here ? "" : "text-muted"}>· Not now</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// --- the view ---

export interface OneAtATimeProps extends PersonHandlers, CircleHandlers {
  deck: Deck;
  kinds: { people: boolean; circles: boolean };
  loading: boolean;
  error: ApiError | undefined;
  onRetry: () => void;
  events: { error: ApiError | undefined; loading: boolean; reload: () => void };
  /** Said when no person or circle is left to show, in place of the card. */
  empty: { title: string; text: string; action: ReactNode } | null;
  onBackToList: () => void;
}

export function OneAtATime({ deck, kinds, loading, error, onRetry, events, empty, onBackToList, ...handlers }: OneAtATimeProps) {
  const [rowsOpen, setRowsOpen] = useState(false);
  const rowsId = useId();
  const { entries, active, current, heading } = deck;

  if (loading) return <div className="mt-3 max-w-[42rem]"><SkeletonCards count={1} label="Loading people and circles" /></div>;

  const of = (kind: IntroEntry["kind"]) => entries.filter((e) => e.kind === kind);
  return (
    <div className="mt-3 max-w-[42rem] space-y-3">
      {error && <ErrorBanner error={error} what="load people and circles" onRetry={onRetry} />}
      {!error && empty && (
        <EmptyState title={empty.title} action={empty.action}>{empty.text}</EmptyState>
      )}

      {entries.length > 0 && (
        <div>
          {current ? (
            <>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-meta text-muted">
                <p>{sourceLine(current)}</p>
                <p>{deck.index + 1} of {active.length}</p>
              </div>
              <IntroCard key={current.key} entry={current} headingRef={heading} {...handlers} />
            </>
          ) : (
            <EndCard deck={deck} headingRef={heading} onBackToList={onBackToList} />
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button variant="quiet" className={cx("-ml-2", CLEAR_OF_BARS)} onClick={deck.previous} disabled={deck.index === 0}>
              <ArrowLeft aria-hidden size={18} /> Previous
            </Button>
            {current && (
              <>
                <Button variant="quiet" className={CLEAR_OF_BARS} onClick={deck.notNow}>Not now</Button>
                <Button className={CLEAR_OF_BARS} onClick={deck.next}>Next <ArrowRight aria-hidden size={18} /></Button>
              </>
            )}
          </div>
          {current && <p className="mt-1.5 text-meta text-muted">Not now only moves on. Nobody is told, and nothing is saved.</p>}
          {entries.some((e) => e.kind === "person" && avatarSrc(e.person.avatar)) && (
            <p className="mt-1 text-meta text-muted">Avatars are AI-generated illustrations.</p>
          )}
        </div>
      )}

      {(entries.length > 0 || events.error) && (
        <div className="border-t border-line pt-2">
          <button type="button" aria-expanded={rowsOpen} aria-controls={rowsId} onClick={() => setRowsOpen(!rowsOpen)}
            className={cx("inline-flex min-h-11 items-center gap-1.5 rounded-control font-semibold underline underline-offset-2", CLEAR_OF_BARS)}>
            <ChevronDown aria-hidden size={18} className={rowsOpen ? "rotate-180" : undefined} />
            See everyone ({entries.length})
          </button>
          <div id={rowsId} hidden={!rowsOpen}>
            {kinds.people && <Row title="People" kind="people" entries={of("person")} deck={deck} />}
            {kinds.circles && <Row title="Circles" kind="circles" entries={of("circle")} deck={deck} />}
            <Row title="Events" kind="events" entries={of("event")} deck={deck} note="Filters don't apply to events.">
              {events.error && <ErrorBanner error={events.error} what="load events" onRetry={events.reload} />}
              {events.loading && <p role="status" className="text-meta text-muted">Loading events</p>}
            </Row>
          </div>
        </div>
      )}
    </div>
  );
}

function EndCard({ deck, headingRef, onBackToList }: { deck: Deck; headingRef: RefObject<HTMLHeadingElement | null>; onBackToList: () => void }) {
  return (
    <div className={LETTER}>
      <h2 ref={headingRef} tabIndex={-1} className={cx("font-display text-h1", CLEAR_OF_BARS)}>That&apos;s everyone for now.</h2>
      <div className={cx(ACTIONS, "flex flex-wrap gap-2")}>
        {/* With every card set aside there is nothing to start; Bring back is the way on. */}
        {deck.active.length > 0 && <Button onClick={deck.startAgain}>Start again</Button>}
        <Button variant="quiet" onClick={onBackToList}>Back to the list</Button>
        {deck.asideCount > 0 && <Button variant="quiet" onClick={deck.bringBack}>Bring back {deck.asideCount} you set aside</Button>}
      </div>
    </div>
  );
}
