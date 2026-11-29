"use client";

import Link from "next/link";
import { BadgeCheck, Ban, CalendarDays, Check, Clock, EllipsisVertical, History, Hourglass, MapPin, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import type { CircleCard as CircleCardData, EventCard as EventCardData, PersonCard as PersonCardData } from "@/lib/api/types";
import { useToast, useVocab } from "@/lib/app-context";
import { formatEventWhen, formatPrice, formatTimeRange, plural } from "@/lib/format";
import { useAction } from "@/lib/use-query";
import { Cover } from "./cover";
import { Banner, Button, Chip, ConfirmDialog, cx, Field, Sheet, Textarea } from "./ui";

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

function Done({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 font-semibold text-success">
      <Check aria-hidden size={16} strokeWidth={2.5} />
      {children}
    </span>
  );
}

function Avatar({ name }: { name: string }) {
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
  person, reason, citedFields, source, onBlocked, headingLevel = 3,
}: {
  person: PersonCardData; reason?: string; citedFields?: string[]; source?: string;
  onBlocked?: (id: string) => void; headingLevel?: 2 | 3;
}) {
  const { label } = useVocab();
  const toast = useToast();
  const action = useAction();
  const [rel, setRel] = useState(person.relationship);
  const [menu, setMenu] = useState<null | "menu" | "block" | "report">(null);
  const [reportReason, setReportReason] = useState("");
  const name = person.display_name;
  const Heading = `h${headingLevel}` as const;

  const ask = async () => {
    const request = await action.run("ask", () => api.sendRequest(person.id));
    if (!request) return;
    setRel({ status: "request_sent", request_id: request.id, connection_id: null });
    toast(`Request sent to ${name}. They'll see it in Needs your reply.`);
  };
  const withdraw = async () => {
    if (!rel.request_id) return;
    const id = rel.request_id;
    const ok = await action.run("withdraw", async () => (await api.withdrawRequest(id), true));
    if (!ok) return;
    setRel({ status: "none", request_id: null, connection_id: null });
    toast(`Request withdrawn. ${name} will no longer see it.`);
  };
  const block = async () => {
    const ok = await action.run("block", () => api.createBlock(person.id));
    if (!ok) return;
    setMenu(null);
    toast(`${name} is blocked. They won't be told.`);
    onBlocked?.(person.id);
  };
  const report = async () => {
    const ok = await action.run("report", () => api.createReport(person.id, reportReason));
    if (!ok) return;
    setMenu(null);
    setReportReason("");
    toast(`Report sent to the admin. ${name} won't be told.`);
  };

  const meta = [label(person.stage), person.area && label(person.area), person.industry && label(person.industry)].filter(Boolean);
  const tags = [...(person.interests ?? []), ...(person.challenges ?? [])];

  return (
    <article aria-label={name} className={cx(CARD, reason && AI_EDGE)}>
      <div className="flex items-start gap-3">
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <Heading className="break-words font-display text-title">{name}</Heading>
          <p className="text-meta text-muted">{meta.join(" · ")}</p>
        </div>
        <button
          type="button"
          onClick={() => setMenu("menu")}
          aria-label={`More options for ${name}`}
          className="-mr-2 -mt-2 grid size-11 flex-none place-items-center rounded-control text-muted hover:bg-tint"
        >
          <EllipsisVertical aria-hidden size={20} />
        </button>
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
      {action.error && menu === null && (
        <Banner tone="error" title="That didn't go through.">{action.error.message} Nothing was sent.</Banner>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {rel.status === "none" && (
          <Button onClick={ask} busy={action.pending === "ask"}>Ask to connect</Button>
        )}
        {rel.status === "request_sent" && (
          <>
            <Done>Requested</Done>
            <Button variant="quiet" onClick={withdraw} busy={action.pending === "withdraw"}>Withdraw</Button>
          </>
        )}
        {rel.status === "request_received" && (
          <>
            <span className="font-semibold">{name} asked to connect</span>
            <Link href="/connections" className="inline-flex min-h-11 items-center px-2 underline underline-offset-2">Reply in Connections</Link>
          </>
        )}
        {rel.status === "connected" && (
          <>
            <Done>Connected</Done>
            <Link href={`/connections/${rel.connection_id}`} className="inline-flex min-h-11 items-center px-2 underline underline-offset-2">Open connection</Link>
          </>
        )}
      </div>

      <Sheet open={menu === "menu"} onClose={() => setMenu(null)} title={`Options for ${name}`}>
        <div className="space-y-3">
          <Button className="w-full" onClick={() => setMenu("report")}>Report {name} to the admin</Button>
          <Button variant="danger" className="w-full" onClick={() => setMenu("block")}>Block {name}</Button>
          <p className="text-meta text-muted">Neither action is ever shown to {name}.</p>
        </div>
      </Sheet>
      <ConfirmDialog
        open={menu === "block"} onClose={() => setMenu(null)} onConfirm={block}
        title={`Block ${name}?`} confirmLabel={`Block ${name}`} busy={action.pending === "block"}
      >
        <p>You won&apos;t see each other in Discover, event lists or suggestions, and neither of you can send the other a request.</p>
        <p>Any shared contact details are hidden. {name} is not told. You can unblock from Connections.</p>
        {action.error && <Banner tone="error">{action.error.message}</Banner>}
      </ConfirmDialog>
      <Sheet
        open={menu === "report"} onClose={() => setMenu(null)} title={`Report ${name}`}
        footer={
          <>
            <Button variant="quiet" onClick={() => setMenu(null)}>Cancel</Button>
            <Button onClick={report} busy={action.pending === "report"} disabled={!reportReason.trim()}>Send report to the admin</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>Only the admin sees a report, with your name and reason. {name} is not told.</p>
          <Field label="What happened?" help="Up to 500 characters." error={action.error?.fieldMessage("reason")}>
            {(p) => <Textarea {...p} maxLength={500} value={reportReason} onChange={(e) => setReportReason(e.target.value)} />}
          </Field>
          {action.error && !action.error.fieldMessage("reason") && <Banner tone="error">{action.error.message} Your text is still here.</Banner>}
        </div>
      </Sheet>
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
  circle, reason, citedFields, source, poster,
}: { circle: CircleCardData; reason?: string; citedFields?: string[]; source?: string; poster?: boolean }) {
  const { label } = useVocab();
  const toast = useToast();
  const action = useAction();
  const [status, setStatus] = useState(circle.my_membership);
  const open = circle.admission_policy === "open";

  const join = async () => {
    const result = await action.run("join", () => api.joinCircle(circle.id));
    if (!result) return;
    setStatus(result.membership);
    toast(result.membership === "member" ? `You joined ${circle.name}.` : `Asked to join ${circle.name}. The facilitator will reply.`);
  };
  const leave = async () => {
    const wasMember = status === "member";
    const ok = await action.run("leave", async () => (await api.leaveCircle(circle.id), true));
    if (!ok) return;
    setStatus("none");
    toast(wasMember ? `You left ${circle.name}.` : "Request withdrawn.");
  };

  const meta = ["Circle", circle.area && label(circle.area), circle.meeting_mode && label(circle.meeting_mode), open ? "Open to join" : "Facilitator approves"].filter(Boolean);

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
      {action.error && <Banner tone="error" title="That didn't go through.">{action.error.message}</Banner>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {status === "none" && <Button onClick={join} busy={action.pending === "join"}>{open ? "Join circle" : "Ask to join"}</Button>}
        {status === "applicant" && (
          <>
            <Done>Asked to join</Done>
            <Button variant="quiet" onClick={leave} busy={action.pending === "leave"}>Withdraw</Button>
          </>
        )}
        {status === "member" && (
          <>
            <Done>{circle.i_am_facilitator ? "You facilitate this" : "Member"}</Done>
            <Link href={`/circles/${circle.id}`} className="inline-flex min-h-11 items-center px-2 underline underline-offset-2">Open circle</Link>
          </>
        )}
      </div>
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
