"use client";

import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { CircleCard, EventCard, PersonCard } from "@/lib/api/types";
import { useVocab } from "@/lib/app-context";
import { focusIfLost } from "@/lib/focus-after";
import { formatDayNumber, formatLongDay, formatMonthShort, formatPrice, formatTimeRange, formatWeekday } from "@/lib/format";
import { circleSentences, personSentences } from "@/lib/letter";
import { useNow } from "@/lib/use-now";
import { Avatar } from "./avatar";
import {
  CircleActions, CircleError, PersonActions, PersonDialogs, PersonError, PersonMenuButton, useCircleActions, usePersonActions,
  type CircleHandlers, type PersonHandlers,
} from "./card-actions";
import { CircleLabels, EventStatusChips, ReasonLine } from "./cards";
import { IntentLink } from "./intent-link";
import { Chip, cx, FactTile, LinkButton } from "./ui";

export type IntroEntry =
  | { key: string; kind: "person"; name: string; person: PersonCard; reason?: string; citedFields?: string[] }
  | { key: string; kind: "circle"; name: string; circle: CircleCard; reason?: string; citedFields?: string[] }
  | { key: string; kind: "event"; name: string; event: EventCard };

type Heading = { headingRef: RefObject<HTMLHeadingElement | null> };
/** Focus on a heading or a button stops clear of the fixed tab bar and, on phones, the Suggest bar. */
export const CLEAR_OF_BARS = "scroll-mt-6 max-lg:scroll-mb-24 max-md:scroll-mb-44";
/** The same for the links and buttons of a card's action row. */
export const ACTIONS = "mt-4 [&_:is(a,button)]:scroll-mt-6 max-lg:[&_:is(a,button)]:scroll-mb-24 max-md:[&_:is(a,button)]:scroll-mb-44";
export const LETTER = "rounded-card-lg border border-line bg-surface p-5 md:p-8";

function Letter({
  entryKey, name, title, picture, lead, sentences, labels, reason, citedFields, menu, children, headingRef,
}: Heading & {
  entryKey: string; name: string; title: ReactNode; picture: ReactNode; lead?: string | null; sentences?: string[]; labels?: ReactNode;
  reason?: string; citedFields?: string[]; menu?: ReactNode; children: ReactNode;
}) {
  return (
    <article aria-label={name} className={LETTER}>
      <div className="flex items-start gap-4">
        {picture}
        <h2 ref={headingRef} tabIndex={-1} data-entry={entryKey}
          className={cx("min-w-0 flex-1 self-center break-words font-display", name.length > 14 ? "text-title md:text-h1" : "text-h1", CLEAR_OF_BARS)}>
          {title}
        </h2>
        {menu}
      </div>
      {lead && <p className="mt-4 break-words font-display text-title leading-normal">{lead}</p>}
      {sentences?.map((s) => <p key={s} className="mt-3.5 break-words">{s}</p>)}
      {labels}
      {reason && <div className="mt-4"><ReasonLine reason={reason} citedFields={citedFields ?? []} /></div>}
      {children}
    </article>
  );
}

/** When a finished action took the button that had focus, focus goes back to the card's name. */
function useFocusAfterAction(pending: string | null, headingRef: Heading["headingRef"]) {
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (before.current && !pending) focusIfLost(headingRef.current);
    before.current = pending;
  }, [pending, headingRef]);
}

type Of<K extends IntroEntry["kind"]> = Heading & { entry: Extract<IntroEntry, { kind: K }> };

function PersonLetter({ entry, headingRef, ...handlers }: Of<"person"> & PersonHandlers) {
  const { person, name } = entry;
  const { label } = useVocab();
  const ctl = usePersonActions(person, handlers);
  useFocusAfterAction(ctl.action.pending, headingRef);
  return (
    <Letter
      entryKey={entry.key} name={name} title={`Meet ${name}`} headingRef={headingRef} reason={entry.reason} citedFields={entry.citedFields}
      picture={<Avatar id={person.id} name={name} avatar={person.avatar} size="letter" />}
      lead={person.summary} sentences={personSentences(person, label)}
      labels={person.faith_context && <p className="mt-3.5 flex flex-wrap"><Chip tone="outline">Faith context: {person.faith_context}</Chip></p>}
      menu={<PersonMenuButton ctl={ctl} className={cx("-mr-2 -mt-2", CLEAR_OF_BARS)} />}
    >
      <div className={cx(ACTIONS, "space-y-2.5")}><PersonError ctl={ctl} /><PersonActions ctl={ctl} link={IntentLink} /></div>
      <PersonDialogs ctl={ctl} />
    </Letter>
  );
}

function CircleLetter({ entry, headingRef, ...handlers }: Of<"circle"> & CircleHandlers) {
  const { circle, name } = entry;
  const { label } = useVocab();
  const ctl = useCircleActions(circle, handlers);
  useFocusAfterAction(ctl.action.pending, headingRef);
  return (
    <Letter
      entryKey={entry.key} name={name} headingRef={headingRef} reason={entry.reason} citedFields={entry.citedFields}
      title={<IntentLink href={`/circles/${circle.id}`} className={cx("underline-offset-2 hover:underline", CLEAR_OF_BARS)}>{name}</IntentLink>}
      picture={<Avatar id={circle.id} name={name} size="letter" />}
      lead={circle.purpose} sentences={circleSentences(circle, label)}
      labels={(circle.faith_tagged || circle.community_tagged) && <div className="mt-3.5"><CircleLabels circle={circle} /></div>}
    >
      <div className={cx(ACTIONS, "space-y-2.5")}><CircleError ctl={ctl} /><CircleActions ctl={ctl} link={IntentLink} /></div>
    </Letter>
  );
}

function EventLetter({ entry: { key, name, event: e }, headingRef }: Of<"event">) {
  const now = useNow();
  return (
    <Letter
      entryKey={key} name={name} title={name} headingRef={headingRef}
      picture={
        <div aria-hidden className="grid size-24 flex-none grid-rows-[auto_1fr] overflow-hidden rounded-cover border border-line-strong text-center leading-none">
          <span className="bg-base-2 py-1.5 text-body leading-none">{formatMonthShort(e.starts_at)}</span>
          <span className="grid place-items-center font-display text-h1 font-semibold">{formatDayNumber(e.starts_at)}</span>
        </div>
      }
    >
      <div className="mt-4 space-y-3">
        <FactTile tile={<CalendarDays size={20} />} title={`${formatWeekday(e.starts_at)} ${formatLongDay(e.starts_at, now)}`}>{formatTimeRange(e.starts_at, e.ends_at)}</FactTile>
        <FactTile tile={<MapPin size={20} />} title={e.mode === "online" ? "Online" : e.venue_name ?? "Venue to be confirmed"}>{e.mode === "hybrid" && "Also online"}</FactTile>
        <FactTile tile={<Ticket size={20} />} title={formatPrice(e.price_amount, e.price_currency)} />
        <EventStatusChips event={e} />
      </div>
      <div className={ACTIONS}><IntentLink link={LinkButton} href={`/events/${e.id}`}>See event</IntentLink></div>
    </Letter>
  );
}

/** One person, circle or event as a short letter (ux.md §12.3). */
export function IntroCard({ entry, headingRef, onBlocked, onRelationship, onMembership }: Heading & { entry: IntroEntry } & PersonHandlers & CircleHandlers) {
  switch (entry.kind) {
    case "person": return <PersonLetter entry={entry} headingRef={headingRef} onBlocked={onBlocked} onRelationship={onRelationship} />;
    case "circle": return <CircleLetter entry={entry} headingRef={headingRef} onMembership={onMembership} />;
    case "event": return <EventLetter entry={entry} headingRef={headingRef} />;
  }
}
