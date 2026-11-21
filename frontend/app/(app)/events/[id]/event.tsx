"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin, Wrench } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EventStatusChips, PersonCard } from "@/components/cards";
import {
  Banner, Button, Card, ConsequenceSummary, EmptyState, ErrorBanner, Field, LinkButton, NotFoundPanel, Sheet,
  SkeletonCards, TabPanel, Tabs, TextInput,
} from "@/components/ui";
import { api } from "@/lib/api/client";
import type { EventDetail } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { formatEventWhen, formatPrice, formatTime, orUnknown, plural } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";

type Tab = "details" | "going" | "after";

export function EventPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`event:${id}`, () => api.getEvent(id));
  const [tab, setTab] = useState<Tab | null>(null);
  const e = q.data;
  const current: Tab = tab ?? (e?.has_ended ? "after" : "details");

  return (
    <div className="max-w-3xl">
      <Link href="/events" className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2">
        <ArrowLeft aria-hidden size={18} /> Events
      </Link>
      <div className="mt-2">
        {/* An unpublished event is simply not found: no hint that it exists (MN-005). */}
        {q.error?.notFound ? (
          <NotFoundPanel backHref="/events" backLabel="Back to Events" />
        ) : q.error ? (
          <ErrorBanner error={q.error} what="load this event" onRetry={q.reload} />
        ) : q.loading || !e ? (
          <SkeletonCards count={2} label="Loading event" />
        ) : (
          <>
            <h1 className="break-words text-h1">{e.title}</h1>
            <div className="mt-2"><EventStatusChips event={e} showState={e.my.can_manage} /></div>
            {e.my.can_manage && (
              <div className="mt-3"><LinkButton href={`/host/events/${e.id}`}><Wrench aria-hidden size={18} />Host tools for this event</LinkButton></div>
            )}
            <div className="mt-4">
              <Tabs label="Event stages" value={current} onChange={setTab} tabs={[
                { id: "details", label: "Details" }, { id: "going", label: "Going" }, { id: "after", label: "After the event" },
              ]} />
              <TabPanel id={current}>
                {current === "details" && <Details event={e} />}
                {current === "going" && <Going event={e} onChange={q.setData} reload={q.reload} />}
                {current === "after" && <After event={e} reload={q.reload} />}
              </TabPanel>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Details({ event: e }: { event: EventDetail }) {
  return (
    <div className="space-y-4">
      {e.state === "cancelled" && <Banner tone="warning" title="This event was cancelled." live={false} />}
      <p className="flex items-start gap-2"><CalendarDays aria-hidden size={18} className="mt-0.5 flex-none text-muted" />{formatEventWhen(e.starts_at, e.ends_at)} <span className="text-muted">({e.timezone})</span></p>
      <p className="flex items-start gap-2"><MapPin aria-hidden size={18} className="mt-0.5 flex-none text-muted" />
        <span>{e.mode === "online" ? "Online" : e.venue?.name ?? e.venue_text ?? "Venue to be confirmed"}{e.mode === "hybrid" && " · also online"}</span>
      </p>
      {e.description && <p className="whitespace-pre-line break-words">{e.description}</p>}
      <dl className="grid gap-x-4 gap-y-1 md:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Price</dt><dd>{formatPrice(e.price_amount, e.price_currency)} <span className="text-meta text-muted">(pay at the event; there is no booking or payment here)</span></dd>
        {e.includes && (<><dt className="font-semibold">Includes</dt><dd>{e.includes}</dd></>)}
        <dt className="font-semibold">Hosted by</dt><dd>{[e.organiser, ...e.co_hosts].map((p) => p.display_name).join(", ")}</dd>
        {e.capacity != null && (<><dt className="font-semibold">Capacity</dt><dd>{e.capacity}</dd></>)}
        {e.circle && (<><dt className="font-semibold">Circle</dt><dd><Link href={`/circles/${e.circle.id}`} className="underline underline-offset-2">{e.circle.display_name}</Link> <span className="text-meta text-muted">(registering doesn&apos;t make you a member)</span></dd></>)}
      </dl>
      {e.venue && (
        <Card>
          <h2 className="text-lead">Venue</h2>
          <dl className="mt-1 grid gap-x-4 gap-y-1 md:grid-cols-[auto_1fr]">
            <dt className="font-semibold">Name</dt><dd>{e.venue.name}</dd>
            <dt className="font-semibold">Area</dt><dd>{orUnknown(e.venue.area)}</dd>
            <dt className="font-semibold">Directions</dt><dd>{orUnknown(e.venue.address_hint)}</dd>
            <dt className="font-semibold">Notes</dt><dd>{orUnknown(e.venue.notes)}</dd>
          </dl>
        </Card>
      )}
    </div>
  );
}

function Going({ event: e, onChange, reload }: { event: EventDetail; onChange: (e: EventDetail) => void; reload: () => void }) {
  const action = useAction();
  const toast = useToast();
  const set = async (register: boolean) => {
    const r = await action.run("reg", () => (register ? api.register(e.id) : api.unregister(e.id)));
    if (!r) return;
    onChange({ ...e, my: { ...e.my, registered: r.registered }, registered_count: e.registered_count + (r.registered ? 1 : -1) });
    toast(r.registered ? "You're registered. This doesn't list you anywhere or share your details." : "Registration withdrawn.");
    reload();
  };
  if (e.state === "cancelled") return <Banner tone="warning" title="This event was cancelled." live={false}>Registration is closed.</Banner>;
  if (e.has_ended) return <p className="text-muted">This event has ended. {plural(e.registered_count, "person")} registered. See <b>After the event</b> to reconnect.</p>;
  return (
    <div className="space-y-4">
      <p>{plural(e.registered_count, "person has", "people have")} registered.</p>
      <ConsequenceSummary items={[
        "Registering tells the hosts you plan to come. It isn't a booking or a payment.",
        "It doesn't put you in the directory, join a circle or share your contact details.",
        "After the event, the host confirms who was there.",
      ]} />
      {action.error && <ErrorBanner error={action.error} what="change your registration" />}
      {e.my.registered ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-success">You&apos;re registered.</span>
          <Button variant="quiet" onClick={() => set(false)} busy={action.pending === "reg"}>Withdraw registration</Button>
        </div>
      ) : (
        <Button variant="primary" onClick={() => set(true)} busy={action.pending === "reg"}>Register</Button>
      )}
    </div>
  );
}

/** Reconnection is behind confirmed attendance (UX-008, UX-013, CR-017). */
function After({ event: e, reload }: { event: EventDetail; reload: () => void }) {
  const action = useAction();
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const status = e.my.attendance;
  const now = useNow();
  const started = Date.parse(e.starts_at) <= now;
  const list = useQuery(status === "confirmed" && e.has_ended && e.my.reconnect_opted_in ? `reconnect:${e.id}` : null, () => api.getReconnectList(e.id));

  const optIn = async (on: boolean) => {
    const ok = await action.run("opt", () => api.putReconnectConsent(e.id, on));
    if (!ok) return;
    toast(on ? "You're on this event's reconnection list." : "You're off this event's reconnection list.");
    reload();
  };
  const withdrawClaim = async () => {
    const ok = await action.run("withdraw", () => api.withdrawClaim(e.id));
    if (ok) { toast("Claim withdrawn."); reload(); }
  };

  if (e.state === "cancelled") return <Banner tone="warning" title="This event was cancelled." live={false} />;
  if (!started) return <EmptyState title="Not yet">After the event, people whose attendance is confirmed can choose to reconnect here.</EmptyState>;

  if (status === "claimed") {
    return (
      <div className="space-y-3">
        <Banner tone="info" title="Waiting for the host to confirm." live={false}>We&apos;ll show the list once they do. No attendee names are shown until then.</Banner>
        {action.error && <ErrorBanner error={action.error} what="do that" />}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setSheet(true)}>Enter the event code instead</Button>
          <Button variant="quiet" onClick={withdrawClaim} busy={action.pending === "withdraw"}>Withdraw my claim</Button>
        </div>
        <WasThereSheet open={sheet} onClose={() => setSheet(false)} event={e} onDone={reload} codeOnly />
      </div>
    );
  }
  if (status !== "confirmed") {
    return (
      <div className="space-y-3">
        {status === "declined" ? (
          <Banner tone="warning" title="The host couldn't confirm your attendance." live={false}>
            No attendee information is shown. If you were there, contact the host ({e.organiser.display_name}) at the next event, or enter the code they shared.
          </Banner>
        ) : (
          <p>Were you at this event? Enter the code the host shared, or ask the host to confirm. Until your attendance is confirmed, no attendee names are shown.</p>
        )}
        <Button variant="primary" onClick={() => setSheet(true)}>I was there</Button>
        <WasThereSheet open={sheet} onClose={() => setSheet(false)} event={e} onDone={reload} codeOnly={status === "declined"} />
      </div>
    );
  }

  if (!e.has_ended) return <Banner tone="success" title="Your attendance is confirmed." live={false}>Reconnection opens when the event ends.</Banner>;

  return (
    <div className="space-y-4">
      <p className="font-semibold text-success">Your attendance is confirmed{e.my.attendance_source === "code" ? " (by the event code)" : ""}.</p>
      <ConsequenceSummary title="Reconnecting with this event" items={[
        "Only people confirmed at this event who also choose to reconnect see each other here.",
        "This doesn't list you in the directory and shares no contact details.",
        "You can take yourself off this list at any time.",
      ]} />
      {action.error && <ErrorBanner error={action.error} what="change that" />}
      {e.my.reconnect_opted_in ? (
        <>
          <Button variant="quiet" onClick={() => optIn(false)} busy={action.pending === "opt"}>Take me off this list</Button>
          <section aria-labelledby="reconnect">
            <h2 id="reconnect" className="text-title">People from this event</h2>
            <div className="mt-3">
              {list.error ? <ErrorBanner error={list.error} what="load the list" onRetry={list.reload} />
                : list.loading || !list.data ? <SkeletonCards count={2} label="Loading people" />
                : list.data.people.length === 0 ? <EmptyState title="No one else yet">Others appear here when they choose to reconnect.</EmptyState>
                : <div className="grid gap-3 md:grid-cols-2">{list.data.people.map((p) => <PersonCard key={p.id} person={p} source="From this event" onBlocked={list.reload} />)}</div>}
            </div>
          </section>
        </>
      ) : (
        <Button variant="primary" onClick={() => optIn(true)} busy={action.pending === "opt"}>Reconnect with people from this event</Button>
      )}
    </div>
  );
}

function WasThereSheet({
  open, onClose, event: e, onDone, codeOnly,
}: { open: boolean; onClose: () => void; event: EventDetail; onDone: () => void; codeOnly?: boolean }) {
  const action = useAction();
  const toast = useToast();
  const [code, setCode] = useState("");
  const err = action.error;
  const codeMessage =
    err?.code === "rate_limited" ? `Too many tries. Try again at ${err.retryAt ? formatTime(err.retryAt) : "a later time"}, or ask the host to confirm.`
    : err?.code === "code_expired" ? "This event's code has expired. Ask the host to confirm instead."
    : err?.code === "code_invalid" ? "That code didn't work. Check with the host for the current code."
    : err?.fieldMessage("code");

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const r = await action.run("code", () => api.checkin(e.id, code));
    if (!r) return;
    toast("Attendance confirmed. You can now choose to reconnect.");
    onClose();
    onDone();
  };
  const claim = async () => {
    const r = await action.run("claim", () => api.claimAttendance(e.id));
    if (!r) return;
    toast("Sent to the host. We'll show the list once they confirm.");
    onClose();
    onDone();
  };

  return (
    <Sheet open={open} onClose={onClose} title="I was there">
      <div className="space-y-5">
        <form onSubmit={submit} className="space-y-3" noValidate>
          <h3 className="text-lead">Enter the event code</h3>
          <p className="text-muted">If the host shared a code, it confirms you at once. Codes work for 7 days after the event.</p>
          <Field label="Event code" error={codeMessage}>
            {(p) => <TextInput {...p} value={code} onChange={(x) => setCode(x.target.value.toUpperCase())} autoComplete="one-time-code" autoCapitalize="characters" maxLength={12} />}
          </Field>
          {err && !codeMessage && <ErrorBanner error={err} what="check that code" />}
          <Button type="submit" variant="primary" busy={action.pending === "code"} disabled={code.trim().length < 4}>Confirm with code</Button>
        </form>
        {!codeOnly && (
          <div className="space-y-2 border-t border-line pt-4">
            <h3 className="text-lead">No code? Ask the host to confirm</h3>
            <p className="text-muted">{e.organiser.display_name} sees your name and when you asked. Nothing about other attendees is shown while you wait.</p>
            <Button onClick={claim} busy={action.pending === "claim"}>Ask the host to confirm</Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
