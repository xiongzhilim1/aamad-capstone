"use client";

import Link from "next/link";
import { BadgeCheck, Ban, CalendarDays, Check, Clock, History, Hourglass, MapPin, Sparkles } from "lucide-react";
import type { CircleCard as CircleCardData, EventCard as EventCardData, PersonCard as PersonCardData } from "@/lib/api/types";
import { useVocab } from "@/lib/app-context";
import { formatEventWhen, formatPrice, formatTimeRange, plural } from "@/lib/format";
import {
  CircleActions, CircleError, PersonActions, PersonDialogs, PersonError, PersonMenuButton, useCircleActions, usePersonActions,
  type CircleHandlers, type PersonHandlers,
} from "./card-actions";
import { Cover } from "./cover";
import { Chip, cx } from "./ui";

// --- ReasonLine: the AI label, the reason, and the fields it relied on (UX-004) ---

export function ReasonLine({ reason, citedFields }: { reason: string; citedFields: string[] }) {
  const { label } = useVocab();
  return (
    <div className="rounded-control bg-paper px-2.5 py-2">
      <p className="flex items-center gap-1.5 text-meta font-semibold text-muted">
        <Sparkles aria-hidden size={14} />
        Suggested by AI · why:
      </p>
      <p>{reason}</p>
      {citedFields.length > 0 && (
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-meta text-muted">
          Based on what you both share:
          {citedFields.map((f) => <Chip key={f} tone="outline">{label(f)}</Chip>)}
        </p>
      )}
    </div>
  );
}

/** The list card's initial. Avatars show in One at a time only for now (ux.md §12.8, UX-062). */
function Initial({ name }: { name: string }) {
  return (
    <div aria-hidden className="grid size-11 flex-none place-items-center rounded-full bg-base-1 font-display font-semibold text-on-base-1">
      {name.charAt(0)}
    </div>
  );
}

const CARD = "flex flex-col gap-2.5 rounded-card border border-line bg-surface p-4";
const AI_EDGE = "border-l-4 border-l-base-1";

// --- PersonCard ---

/**
 * Shows only what the API returns for another person: public fields. Contact details and
 * "Private: matching" fields are not in the response, so they cannot appear here (UX-005).
 */
export function PersonCard({
  person, reason, citedFields, source, headingLevel = 3, ...handlers
}: PersonHandlers & {
  person: PersonCardData; reason?: string; citedFields?: string[]; source?: string; headingLevel?: 2 | 3;
}) {
  const { label } = useVocab();
  const ctl = usePersonActions(person, handlers);
  const name = person.display_name;
  const Heading = `h${headingLevel}` as const;

  const meta = [label(person.stage), person.area && label(person.area), person.industry && label(person.industry)].filter(Boolean);
  const tags = [...(person.interests ?? []), ...(person.challenges ?? [])];

  return (
    <article aria-label={name} className={cx(CARD, reason && AI_EDGE)}>
      <div className="flex items-start gap-3">
        <Initial name={name} />
        <div className="min-w-0 flex-1">
          <Heading className="break-words font-display text-title">{name}</Heading>
          <p className="text-meta text-muted">{meta.join(" · ")}</p>
        </div>
        <PersonMenuButton ctl={ctl} className="-mr-2 -mt-2" />
      </div>
      {person.summary && <p className="break-words">{person.summary}</p>}
      {(person.looking_for?.length ?? 0) > 0 && (
        <p className="text-meta">
          <span className="text-muted">Looking for: </span>
          {person.looking_for!.map((v) => label(v)).join(", ")}
        </p>
      )}
      {tags.length > 0 && (
        <ul aria-label="Interests and challenges" className="flex flex-wrap gap-1.5">
          {tags.map((t) => <li key={t}><Chip>{label(t)}</Chip></li>)}
        </ul>
      )}
      {(person.meeting_mode || person.faith_context) && (
        <p className="text-meta text-muted">
          {[person.meeting_mode && `Meets: ${label(person.meeting_mode).toLowerCase()}`, person.faith_context && `Faith context: ${person.faith_context}`]
            .filter(Boolean).join(" · ")}
        </p>
      )}
      {reason ? <ReasonLine reason={reason} citedFields={citedFields ?? []} /> : source && <p className="text-meta text-muted">{source}</p>}
      <PersonError ctl={ctl} />
      <PersonActions ctl={ctl} className="mt-auto pt-1" />
      <PersonDialogs ctl={ctl} />
    </article>
  );
}

// --- CircleCard ---

export function CircleLabels({ circle }: { circle: Pick<CircleCardData, "faith_tagged" | "faith_context_label" | "community_tagged" | "community_label"> }) {
  if (!circle.faith_tagged && !circle.community_tagged) return null;
  return (
    <p className="flex flex-wrap gap-1.5">
      {circle.faith_tagged && <Chip tone="outline">Faith-centred{circle.faith_context_label ? `: ${circle.faith_context_label}` : ""}</Chip>}
      {circle.community_tagged && <Chip tone="outline">Community{circle.community_label ? `: ${circle.community_label}` : ""}</Chip>}
    </p>
  );
}

export function CircleCard({
  circle, reason, citedFields, source, poster, ...handlers
}: CircleHandlers & { circle: CircleCardData; reason?: string; citedFields?: string[]; source?: string; poster?: boolean }) {
  const { label } = useVocab();
  const ctl = useCircleActions(circle, handlers);
  const meta = ["Circle", circle.area && label(circle.area), circle.meeting_mode && label(circle.meeting_mode), circle.admission_policy === "open" ? "Open to join" : "Facilitator approves"].filter(Boolean);

  return (
    <article aria-label={circle.name} className={cx(CARD, poster && "rounded-card-lg overflow-hidden", reason && AI_EDGE)}>
      {poster && <Cover id={circle.id} name={circle.name} variant="poster" className="-mx-4 -mt-4 mb-1 aspect-video" />}
      <div className="flex items-start gap-3">
        {!poster && <Cover id={circle.id} name={circle.name} variant="tile" className="size-11 rounded-card" />}
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-display text-title">
            <Link href={`/circles/${circle.id}`} className="inline-block min-h-6 underline-offset-2 hover:underline">{circle.name}</Link>
          </h3>
          <p className="text-meta text-muted">{meta.join(" · ")}</p>
        </div>
      </div>
      <CircleLabels circle={circle} />
      <p className="break-words">{circle.purpose}</p>
      {(circle.tags?.length ?? 0) > 0 && (
        <ul aria-label="Topics" className="flex flex-wrap gap-1.5">
          {circle.tags!.map((t) => <li key={t}><Chip>{label(t)}</Chip></li>)}
        </ul>
      )}
      {circle.member_count != null && <p className="text-meta text-muted">{plural(circle.member_count, "member")}</p>}
      {reason ? <ReasonLine reason={reason} citedFields={citedFields ?? []} /> : source && <p className="text-meta text-muted">{source}</p>}
      <CircleError ctl={ctl} />
      <CircleActions ctl={ctl} className="mt-auto pt-1" />
    </article>
  );
}

// --- EventCard ---

const STATE_LABEL: Record<EventCardData["state"], string> = {
  draft: "Draft · only you can see it",
  submitted: "Waiting for the admin",
  approved: "Published",
  rejected: "Not approved",
  cancelled: "Cancelled",
};

export function EventStatusChips({ event, showState }: { event: EventCardData; showState?: boolean }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {showState && <Chip tone={event.state === "approved" ? "tint" : "base"}>{STATE_LABEL[event.state]}</Chip>}
      {!showState && event.state === "cancelled" && <Chip tone="stop"><Ban aria-hidden size={14} />Cancelled</Chip>}
      {event.added_after_event && <Chip tone="outline"><History aria-hidden size={14} />Added after the event</Chip>}
      {event.has_ended && <Chip tone="outline"><Clock aria-hidden size={14} />Ended</Chip>}
      {event.my.registered && <Chip tone="good"><Check aria-hidden size={14} />You registered</Chip>}
      {event.my.attendance === "confirmed" && <Chip tone="good"><BadgeCheck aria-hidden size={14} />Attendance confirmed</Chip>}
      {event.my.attendance === "claimed" && <Chip tone="wait"><Hourglass aria-hidden size={14} />Waiting for the host</Chip>}
    </p>
  );
}

export function EventCard({ event, href, showState }: { event: EventCardData; href: string; showState?: boolean }) {
  return (
    <article aria-label={event.title} className={CARD}>
      <h3 className="break-words text-lead">
        <Link href={href} className="inline-block min-h-6 underline-offset-2 hover:underline">{event.title}</Link>
      </h3>
      <p className="flex items-start gap-2 text-body">
        <CalendarDays aria-hidden size={18} className="mt-0.5 flex-none text-muted" />
        {formatEventWhen(event.starts_at, event.ends_at)}
      </p>
      <p className="flex items-start gap-2 text-body">
        <MapPin aria-hidden size={18} className="mt-0.5 flex-none text-muted" />
        <span className="break-words">{event.mode === "online" ? "Online" : event.venue_name ?? "Venue to be confirmed"}</span>
      </p>
      <p className="text-meta text-muted">{formatPrice(event.price_amount, event.price_currency)}</p>
      <EventStatusChips event={event} showState={showState} />
    </article>
  );
}

/** Timeline card (ux.md §9.3): time first, cover on the right. The title link covers the whole card. */
export function TimelineEventCard({ event: e, href }: { event: EventCardData; href: string }) {
  return (
    <article aria-label={e.title} className="relative flex gap-3 rounded-card-lg border border-line bg-surface p-3 pl-4 hover:border-line-strong">
      <div className="min-w-0 flex-1 space-y-1 py-1">
        <p className="text-muted">{formatTimeRange(e.starts_at, e.ends_at)}</p>
        <h3 className={cx("break-words font-display text-title", e.state === "cancelled" && "line-through decoration-1")}>
          <Link href={href} className="inline-block min-h-6 underline-offset-2 after:absolute after:inset-0 hover:underline">{e.title}</Link>
        </h3>
        <p className="flex items-start gap-1.5 text-muted">
          <MapPin aria-hidden size={16} className="mt-1 flex-none" />
          <span className="min-w-0 break-words">{e.mode === "online" ? "Online" : e.venue_name ?? "Venue to be confirmed"}{e.mode === "hybrid" && " · also online"}</span>
        </p>
        <p className="text-muted">{formatPrice(e.price_amount, e.price_currency)}</p>
        <EventStatusChips event={e} />
      </div>
      <Cover id={e.id} name={e.title} variant="card" muted={e.state === "cancelled"} className="size-20 rounded-cover md:size-28" />
    </article>
  );
}
