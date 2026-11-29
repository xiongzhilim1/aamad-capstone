"use client";

import { Download } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EntryButton, goneIsFine, ItemText, NoteEntry, noteDate } from "@/components/journal";
import { Banner, Button, Card, ConfirmDialog, cx, ErrorBanner, QueueSection, Sheet } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { JournalItem, PastConnection, S } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { formatDay, formatShortDay } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";

// --- Past connections (ux.md §10.2): read-only, name and dates only ---

const PAST_HEADING = "past-connections";

export function PastConnections({ entries, onChange }: { entries: PastConnection[]; onChange: (next: PastConnection[]) => void }) {
  const refocus = useRef(false);
  const settle = (next: PastConnection[]) => {
    refocus.current = true;
    onChange(next.filter((e) => e.notes.length + e.items.length > 0));
  };
  useEffect(() => {
    // After a delete the control is gone: the section heading, or the page title when the section goes too.
    if (refocus.current) document.getElementById(entries.length ? PAST_HEADING : "connections-title")?.focus();
    refocus.current = false;
  }, [entries]);
  if (entries.length === 0) return null;
  return (
    <QueueSection title="Past connections" count={entries.length} headingId={PAST_HEADING}
      hint="People you're no longer connected with. Your notes are read-only. Delete them whenever you like.">
      {entries.map((e) => (
        <PastEntry key={e.connection_id} entry={e} onChange={(next) => settle(entries.map((x) => (x === e ? next : x)))} />
      ))}
    </QueueSection>
  );
}

function PastEntry({ entry, onChange }: { entry: PastConnection; onChange: (next: PastConnection) => void }) {
  const toast = useToast();
  const now = useNow();
  const id = useId();
  const action = useAction();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const name = entry.display_name;

  const deleteAll = async () => {
    const ok = await action.run("all", async () => (await goneIsFine(api.deletePastConnection(entry.connection_id)), true));
    if (!ok) return;
    setAsking(false);
    toast(`Your notes about ${name} are deleted.`);
    onChange({ ...entry, notes: [], items: [] });
  };
  const deleteItem = async (item: JournalItem) => {
    if (action.pending) return;
    const ok = await action.run(item.id, async () => (await goneIsFine(api.deleteItem(entry.connection_id, item.id)), true));
    if (!ok) return;
    toast("Item deleted.");
    onChange({ ...entry, items: entry.items.filter((x) => x.id !== item.id) });
  };

  return (
    <Card>
      <h3 className="break-words text-lead">{name}</h3>
      <p className="text-meta text-muted">Connected {formatDay(entry.connected_at)}, ended {formatDay(entry.ended_at)}</p>
      <Button variant="quiet" className="-ml-4" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide notes" : `Show notes (${entry.notes.length + entry.items.length})`}<span className="sr-only"> about {name}</span>
      </Button>
      <div id={id}>
        {open && (
          <>
            {entry.notes.map((note) => (
              <NoteEntry key={note.id} note={note} date={noteDate(note, entry.notes, now)} name={name} now={now} headingLevel={4}
                onDelete={async () => {
                  await goneIsFine(api.deleteNote(entry.connection_id, note.id));
                  toast("Note deleted.");
                  onChange({ ...entry, notes: entry.notes.filter((x) => x.id !== note.id) });
                }} />
            ))}
            {entry.items.length > 0 && (
              <section aria-label={`Open items about ${name}`} className="border-t border-line pt-3">
                <h4 className="text-body font-semibold">Open items</h4>
                <ul className="divide-y divide-line">
                  {entry.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3">
                      <span className="min-w-0 flex-1 py-2"><ItemText item={item} /></span>
                      <EntryButton label={`Delete item from ${formatShortDay(item.created_at, now)}: ${(item.text ?? "").slice(0, 60)}`} onClick={() => deleteItem(item)}>Delete</EntryButton>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {action.error && !asking && <Banner tone="error">Couldn&apos;t delete that. Nothing changed; please try again.</Banner>}
            <Button variant="danger" className="mt-3" onClick={() => { action.clearError(); setAsking(true); }}>Delete all my notes about {name}</Button>
          </>
        )}
      </div>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={deleteAll} busy={action.pending === "all"}
        title={`Delete all your notes about ${name}?`} cancelLabel="Keep notes" confirmLabel="Delete all">
        <p>They can&apos;t be brought back.</p>
        {action.error && <Banner tone="error" action={<Button autoFocus onClick={deleteAll}>Retry</Button>}>Couldn&apos;t delete your notes. Nothing changed.</Banner>}
      </ConfirmDialog>
    </Card>
  );
}

// --- Who you enjoy meeting (US-029): no names, no ranking ---

export function Reflection() {
  const q = useQuery("reflection", () => api.getReflection());
  const r = q.data;
  return (
    <section aria-labelledby="reflection" className="rounded-card-lg bg-base-2 p-4">
      <h2 id="reflection" className="text-lead">Who you enjoy meeting</h2>
      {q.error ? (
        <div className="mt-2"><ErrorBanner error={q.error} what="load this" onRetry={q.reload} /></div>
      ) : !r ? (
        <div role="status" aria-label="Loading your figures" className="pc-skeleton mt-3 h-3 w-3/4 rounded-md" />
      ) : r.ratings === 0 || r.average_rating === null ? (
        <p className="mt-1">Rate a check-in to start seeing patterns here.</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Figure label="Check-ins you reported" value={r.check_ins} />
            <Figure label="Times you met" value={r.times_met} />
            <Figure label="Your average rating" value={`${r.average_rating} of 5`} />
            <Figure label="Open items" value={r.open_items} />
          </dl>
          {r.often_care_about.length > 0 && (
            <p className="mt-3">People you rated 4 or 5 most often care about {r.often_care_about.map((t) => t.label).join(" and ")}.</p>
          )}
        </>
      )}
      <p className="mt-2 text-meta text-muted">From your own check-ins and notes. Only you can see it. It changes nothing about who you&apos;re shown.</p>
    </section>
  );
}

const Figure = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex flex-col-reverse justify-end rounded-card bg-surface p-3">
    <dt className="text-meta text-muted">{label}</dt>
    <dd className="font-display text-title font-semibold">{value}</dd>
  </div>
);

// --- Your journal file: export (US-030) ---

type Format = S["JournalExport"]["format"];

export function ExportJournal({ empty }: { empty: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <QueueSection title="Your journal file">
      <p>Keep a copy of what you wrote, outside the app.</p>
      <Button onClick={() => setOpen(true)}>Export my journal</Button>
      <ExportSheet open={open} onClose={() => setOpen(false)} empty={empty} />
    </QueueSection>
  );
}

function ExportSheet({ open, onClose, empty }: { open: boolean; onClose: () => void; empty: boolean }) {
  return (
    <Sheet open={open} onClose={onClose} title="Export my journal">
      <ExportBody empty={empty} onDone={onClose} />
    </Sheet>
  );
}

function ExportBody({ empty, onDone }: { empty: boolean; onDone: () => void }) {
  const toast = useToast();
  const action = useAction();
  const [understood, setUnderstood] = useState(false);
  const last = useRef<Format>("md");
  const id = useId();
  if (empty || action.error?.code === "nothing_to_export") return <p>There&apos;s nothing to export yet.</p>;

  const download = async (format: Format) => {
    last.current = format;
    const file = await action.run("export", () => api.exportJournal(format));
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: file.filename });
    a.click();
    // The download has taken its own reference by then; the text should not stay reachable.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast("Your journal file is downloaded.");
    onDone();
  };
  const busy = action.pending !== null;
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-body">In the file</h3>
        <p>Your notes, open items and check-ins, with names and dates, including past connections.</p>
      </div>
      <div>
        <h3 className="text-body">Not in the file</h3>
        <p>Contact details, anything others keep private, their check-ins or ratings, anyone you&apos;ve blocked.</p>
      </div>
      <Banner tone="warning" live={false}>This file holds your notes about other people, and it isn&apos;t encrypted. Keep it somewhere safe.</Banner>
      <div className="flex items-center gap-3">
        <input id={id} type="checkbox" checked={understood} disabled={busy} onChange={(e) => setUnderstood(e.target.checked)} className="size-6 flex-none accent-base-1" />
        <label htmlFor={id} className="flex min-h-11 items-center font-semibold">I understand</label>
      </div>
      {action.error && (
        <Banner tone="error" action={<Button autoFocus onClick={() => download(last.current)} disabled={!understood}>Retry</Button>}>Nothing was downloaded.</Banner>
      )}
      <p role="status" className={cx(!busy && "sr-only")}>{busy ? "Preparing your file…" : ""}</p>
      <div className="flex flex-wrap gap-2">
        {([["md", "Download Markdown"], ["json", "Download JSON"]] as const).map(([format, label]) => (
          <Button key={format} disabled={!understood || busy} onClick={() => download(format)}><Download aria-hidden size={18} />{label}</Button>
        ))}
      </div>
    </div>
  );
}
