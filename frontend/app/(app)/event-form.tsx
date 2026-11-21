"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Banner, Button, ErrorBanner, Field, PageHeader, Select, Textarea, TextInput } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { EventDetail, S } from "@/lib/api/types";
import { useSession, useToast } from "@/lib/app-context";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";

export function NewEvent() {
  const { user } = useSession();
  const router = useRouter();
  if (user && !user.roles.includes("organiser")) {
    return <Banner tone="warning" title="Only organisers can create events." live={false}>The admin can give you the organiser role.</Banner>;
  }
  return (
    <div className="max-w-2xl">
      <Link href="/host" className="-ml-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-2"><ArrowLeft aria-hidden size={18} /> Host tools</Link>
      <div className="mt-2"><PageHeader title="New event" lede="Save a draft first. Only you and the admin see it until the admin approves it." /></div>
      <div className="mt-5"><EventForm onSaved={(e) => router.replace(`/host/events/${e.id}`)} /></div>
    </div>
  );
}

/** Draft form (US-012). Past dates are allowed: the event is labelled "Added after the event". */
export function EventForm({ event, onSaved, onCancel }: { event?: EventDetail; onSaved: (e: EventDetail) => void; onCancel?: () => void }) {
  const venues = useQuery("venues", () => api.listVenues());
  const circles = useQuery("circles:all", () => api.listCircles());
  const action = useAction();
  const toast = useToast();
  const [f, setF] = useState({
    title: event?.title ?? "", description: event?.description ?? "",
    starts_at: event ? toLocalInput(event.starts_at) : "", ends_at: event ? toLocalInput(event.ends_at) : "",
    mode: (event?.mode ?? "in_person") as S["EventMode"],
    venue_id: event?.venue?.id ?? "", venue_text: event?.venue_text ?? "",
    capacity: event?.capacity ? String(event.capacity) : "",
    price_amount: event?.price_amount ?? "", price_currency: event?.price_currency ?? "HKD",
    includes: event?.includes ?? "", circle_id: event?.circle?.id ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [local, setLocal] = useState<Record<string, string>>({});
  const err = (k: string) => local[k] ?? action.error?.fieldMessage(k);
  const now = useNow();
  const past = f.starts_at && new Date(f.starts_at).getTime() < now;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (!f.title.trim()) problems.title = "Give the event a title.";
    if (!f.starts_at) problems.starts_at = "Choose when it starts.";
    if (!f.ends_at) problems.ends_at = "Choose when it ends.";
    else if (f.starts_at && new Date(f.ends_at) <= new Date(f.starts_at)) problems.ends_at = "The end must be after the start.";
    setLocal(problems);
    if (Object.keys(problems).length) return;
    const body: S["EventWrite"] = {
      title: f.title.trim(), description: f.description.trim() || null,
      starts_at: fromLocalInput(f.starts_at), ends_at: fromLocalInput(f.ends_at),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Hong_Kong",
      mode: f.mode, venue_id: f.venue_id || null, venue_text: f.venue_id ? null : f.venue_text.trim() || null,
      capacity: f.capacity ? Number(f.capacity) : null,
      price_amount: f.price_amount ? f.price_amount : null, price_currency: f.price_amount ? f.price_currency : null,
      includes: f.includes.trim() || null, circle_id: f.circle_id || null,
    };
    const saved = await action.run("save", () => (event ? api.updateEvent(event.id, body) : api.createEvent(body)));
    if (!saved) return;
    toast("Draft saved. Only you and the admin can see it.");
    onSaved(saved);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Title" error={err("title")}>{(p) => <TextInput {...p} maxLength={120} value={f.title} onChange={(e) => set("title", e.target.value)} />}</Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Starts" error={err("starts_at")}>{(p) => <TextInput {...p} type="datetime-local" value={f.starts_at} onChange={(e) => set("starts_at", e.target.value)} />}</Field>
        <Field label="Ends" error={err("ends_at")}>{(p) => <TextInput {...p} type="datetime-local" value={f.ends_at} onChange={(e) => set("ends_at", e.target.value)} />}</Field>
      </div>
      {past && <Banner tone="info" live={false}>This date is in the past. The event will be labelled &ldquo;Added after the event&rdquo; so the people who came can reconnect. It still needs the admin&apos;s approval.</Banner>}
      <Field label="Format">
        {(p) => (
          <Select {...p} value={f.mode} onChange={(e) => set("mode", e.target.value as S["EventMode"])}>
            <option value="in_person">In person</option><option value="online">Online</option><option value="hybrid">Both</option>
          </Select>
        )}
      </Field>
      {f.mode !== "online" && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Venue" optional help="From the admin's venue list.">
            {(p) => (
              <Select {...p} value={f.venue_id} onChange={(e) => set("venue_id", e.target.value)}>
                <option value="">Not from the list</option>
                {venues.data?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Select>
            )}
          </Field>
          {!f.venue_id && <Field label="Or describe the place" optional>{(p) => <TextInput {...p} maxLength={200} value={f.venue_text} onChange={(e) => set("venue_text", e.target.value)} />}</Field>}
        </div>
      )}
      <Field label="Description" optional>{(p) => <Textarea {...p} maxLength={2000} value={f.description} onChange={(e) => set("description", e.target.value)} />}</Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Price" optional help="Paid at the event. No payments here." error={err("price_amount")}>
          {(p) => <TextInput {...p} inputMode="decimal" value={f.price_amount} onChange={(e) => set("price_amount", e.target.value)} />}
        </Field>
        <Field label="Currency" optional>{(p) => <TextInput {...p} maxLength={3} value={f.price_currency} onChange={(e) => set("price_currency", e.target.value.toUpperCase())} />}</Field>
        <Field label="Capacity" optional>{(p) => <TextInput {...p} type="number" min={1} value={f.capacity} onChange={(e) => set("capacity", e.target.value)} />}</Field>
      </div>
      <Field label="What's included" optional>{(p) => <TextInput {...p} maxLength={200} value={f.includes} onChange={(e) => set("includes", e.target.value)} />}</Field>
      <Field label="Link to a circle" optional help="Registering never makes anyone a member.">
        {(p) => (
          <Select {...p} value={f.circle_id} onChange={(e) => set("circle_id", e.target.value)}>
            <option value="">No circle</option>
            {circles.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </Field>
      {action.error && !action.error.fields.length && <ErrorBanner error={action.error} what="save the draft" />}
      {action.error && <p className="text-muted">What you typed is still here.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={action.pending === "save"}>Save draft</Button>
        {onCancel && <Button variant="quiet" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
