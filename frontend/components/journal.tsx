"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { ApiError } from "@/lib/api/http";
import type { Connection, JournalItem, JournalNote } from "@/lib/api/types";
import { focusIfLost } from "@/lib/focus-after";
import { daysBetween, formatDay, formatLongDay, formatShortDay, formatTime, plural } from "@/lib/format";
import { useAction } from "@/lib/use-query";
import { Cover } from "./cover";
import { Banner, Button, ConfirmDialog, cx, Field, LinkButton, Textarea } from "./ui";

/** Journal pieces (ux.md §10.9): NoteEntry and Chapter, with the note box they share. */

export const NOTE_MAX = 4000;
export const NOTE_LIMIT = 200;
export const ITEM_MAX = 280;
export const ITEM_LIMIT = 50;

/** As the server counts: trimmed, in characters and not UTF-16 units. */
export const textLength = (text: string) => [...text.trim()].length;
const count = (n: number) => n.toLocaleString("en-GB");
export const noteTooLong = (n: number) => (n > NOTE_MAX ? `Keep it under ${count(NOTE_MAX)} characters: ${count(n)} now.` : undefined);
export const ITEM_TOO_LONG = `Keep it under ${ITEM_MAX} characters.`;

// --- failed saves (ux.md §10.7) ---

const SAID_BY_SERVER = new Set(["note_too_long", "note_limit", "item_limit", "blocked_by_you", "unreadable", "validation_error"]);
/** A refusal the person can act on, shown at the field. Anything else is a failed save. */
export function refusal(error: ApiError | null) {
  if (!error) return undefined;
  if (error.code === "item_too_long") return ITEM_TOO_LONG;
  return SAID_BY_SERVER.has(error.code) ? error.message : undefined;
}

/** Deleting something that is already gone has the result the person asked for. */
export async function goneIsFine(call: Promise<unknown>) {
  try {
    await call;
  } catch (e) {
    if (!(e instanceof ApiError && e.notFound)) throw e;
  }
}

/** A save that failed, or the connection that ended meanwhile (404). The text is always kept. */
export function SaveProblem({ error, what, name, onRetry }: { error: ApiError | null; what: "note" | "item"; name: string; onRetry: () => void }) {
  if (!error || refusal(error)) return null;
  if (error.notFound) {
    return (
      <Banner tone="error" action={<LinkButton href="/connections">Back to Connections</LinkButton>}>
        You&apos;re no longer connected with {name}, so this can&apos;t be saved. Copy your text if you need it.
      </Banner>
    );
  }
  return (
    <Banner tone="error" action={<Button onClick={onRetry}>Retry</Button>}>
      Couldn&apos;t save your {what}. Your text is still here.
    </Banner>
  );
}

// --- the note box, for a new note and for an edit ---

export function NoteBox({
  label, value, onChange, error, readOnly, ref,
}: { label: string; value: string; onChange: (v: string) => void; error?: string; readOnly?: boolean; ref?: Ref<HTMLTextAreaElement> }) {
  const n = textLength(value);
  const over = noteTooLong(n);
  // Spoken only from 3,900, in steps of 20, so it does not talk over every key press.
  const spoken = over ? `Keep it under ${count(NOTE_MAX)} characters.` : n >= 3900 ? `About ${Math.ceil((NOTE_MAX - n) / 20) * 20} characters left.` : "";
  return (
    <div>
      <Field label={label} error={over ?? error}>
        {(p) => (
          // autoComplete off: the browser must not keep the text to restore the form later.
          <Textarea {...p} ref={ref} rows={4} dir="auto" autoComplete="off" value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
      {n >= 3500 && !over && <p aria-hidden className="mt-1 text-meta text-muted">{count(n)} of {count(NOTE_MAX)} characters</p>}
      <p role="status" className="sr-only">{spoken}</p>
    </div>
  );
}

// --- NoteEntry ---

/** Same-day notes also get the time, so that no two actions share a name. */
export function noteDate(note: Pick<JournalNote, "created_at">, all: Pick<JournalNote, "created_at">[], now: number) {
  const day = formatLongDay(note.created_at, now);
  return all.filter((n) => formatLongDay(n.created_at, now) === day).length > 1 ? `${day}, ${formatTime(note.created_at)}` : day;
}
export const noteHeadingId = (id: string) => `note-${id}`;

export function NoteEntry({
  note, date, name, now, headingLevel = 3, onSave, onDelete, onDirty,
}: {
  note: JournalNote; date: string; name: string; now: number; headingLevel?: 3 | 4;
  /** Left out under Past connections, where notes are read-only. */
  onSave?: (text: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onDirty?: (dirty: boolean) => void;
}) {
  const Heading = `h${headingLevel}` as const;
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const remove = useAction();
  const edit = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!editing && refocus.current) edit.current?.focus();
    refocus.current = editing;
  }, [editing]);

  const confirmDelete = async () => {
    const ok = await remove.run("delete", async () => (await onDelete(), true));
    if (ok) setAsking(false);
  };

  return (
    <article aria-labelledby={noteHeadingId(note.id)} className="border-t border-line py-3">
      <Heading id={noteHeadingId(note.id)} tabIndex={-1} className="text-body font-semibold">
        {date}
        {note.edited_at && <span className="font-normal text-muted"> · edited {formatShortDay(note.edited_at, now)}</span>}
      </Heading>
      {editing && onSave ? (
        <NoteEditor note={note} date={date} name={name} onSave={onSave} onDone={() => setEditing(false)} onDirty={onDirty} />
      ) : (
        <>
          {note.unreadable
            ? <p className="text-muted">This note can&apos;t be opened.</p>
            : <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note.text}</p>}
          <div className="-ml-2 flex flex-wrap gap-2">
            {onSave && !note.unreadable && <EntryButton ref={edit} label={`Edit note from ${date}`} onClick={() => setEditing(true)}>Edit</EntryButton>}
            <EntryButton label={`Delete note from ${date}`} onClick={() => { remove.clearError(); setAsking(true); }}>Delete</EntryButton>
          </div>
        </>
      )}
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={confirmDelete} busy={remove.pending !== null}
        title="Delete this note?" cancelLabel="Keep note" confirmLabel="Delete note">
        <p>It can&apos;t be brought back.</p>
        {remove.error && (
          <Banner tone="error" action={<Button autoFocus onClick={confirmDelete}>Retry</Button>}>Couldn&apos;t delete your note. Nothing changed.</Banner>
        )}
      </ConfirmDialog>
    </article>
  );
}

/** Quiet text action at 44 px, named in full for assistive tech. */
export function EntryButton({ label, className, ref, ...rest }: {
  label: string; onClick: () => void; className?: string; children: ReactNode; ref?: Ref<HTMLButtonElement>; "aria-disabled"?: boolean;
}) {
  return <button type="button" ref={ref} aria-label={label} {...rest} className={cx("min-h-11 rounded-control px-2 underline underline-offset-2 hover:bg-tint", className)} />;
}

function NoteEditor({ note, date, name, onSave, onDone, onDirty }: {
  note: JournalNote; date: string; name: string; onSave: (text: string) => Promise<void>; onDone: () => void; onDirty?: (dirty: boolean) => void;
}) {
  const [text, setText] = useState(note.text ?? "");
  const action = useAction();
  const box = useRef<HTMLTextAreaElement>(null);
  const changed = text !== (note.text ?? "");
  const n = textLength(text);

  useEffect(() => { box.current?.focus(); }, []);
  useDirty(changed, onDirty);

  const save = async () => {
    if (action.pending) return;
    const ok = await action.run("save", async () => (await onSave(text), true));
    if (ok) onDone();
    else focusIfLost(box.current);
  };
  return (
    <div className="mt-2 space-y-3">
      <NoteBox ref={box} label={`Your note from ${date}`} value={text} onChange={setText} error={refusal(action.error)} readOnly={action.pending !== null} />
      <SaveProblem error={action.error} what="note" name={name} onRetry={save} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} busy={action.pending !== null} disabled={n === 0 || n > NOTE_MAX || !changed || action.error?.notFound}>Save changes</Button>
        <Button variant="quiet" onClick={onDone} disabled={action.pending !== null}>Cancel</Button>
      </div>
    </div>
  );
}

/** Reports unsaved text while it exists, and takes it back on unmount. */
export function useDirty(dirty: boolean, onDirty?: (dirty: boolean) => void) {
  const report = useRef(onDirty);
  useEffect(() => { report.current = onDirty; });
  useEffect(() => {
    if (!dirty) return;
    report.current?.(true);
    return () => report.current?.(false);
  }, [dirty]);
}

// --- read-only items, under Past connections ---

export function ItemText({ item }: { item: JournalItem }) {
  if (item.unreadable) return <span className="text-muted">This item can&apos;t be opened. ({formatDay(item.created_at)})</span>;
  return (
    <span dir="auto" className="[overflow-wrap:anywhere]">
      <span className={item.done ? "text-muted line-through" : undefined}>{item.text}</span>
      {item.done && <span className="text-muted"> · Done</span>}
    </span>
  );
}

// --- Chapter ---

const FOURTEEN_DAYS = 14;

/**
 * The actor's own check-in. `met` on the connection is true when either person reported meeting, so on its
 * own it could show the other person's report (MD-028). It is stated only where it must be the actor's: not
 * met at all, or met with the actor's own rating, which the form asks for only after "Yes, we met".
 */
function ownCheckIn(f: Connection["follow_ups"][number]) {
  if (!f.reported_by_me) return "not reported by you yet";
  if (f.met === false) return "you didn't meet";
  return f.usefulness != null ? "you met" : "reported by you";
}

export function Chapter({ connection: c, now, blockedByMe }: { connection: Connection; now: number; blockedByMe: boolean }) {
  const id = useId();
  const name = c.person.display_name;
  const days = daysBetween(c.connected_at, now);
  const [first, second] = [1, 2].map((n) => c.follow_ups.find((f) => f.number === n));
  const counts = [
    c.journal.notes > 0 && plural(c.journal.notes, "note"),
    c.journal.open_items > 0 && plural(c.journal.open_items, "open item"),
  ].filter(Boolean).join(" · ");
  const points: [text: ReactNode, reached: boolean][] = [
    [`Connected on ${formatDay(c.connected_at)}`, true],
    [`Contact details: you ${c.contact_sharing.mine ? "sharing" : "not yet"} · ${name} ${c.contact_sharing.theirs ? "sharing" : "not yet"}`, c.contact_sharing.mine && c.contact_sharing.theirs],
    ...([["First", first], ["Second", second]] as const).flatMap(([n, f]): [string, boolean][] => (f ? [[`${n} check-in: ${ownCheckIn(f)}`, f.reported_by_me]] : [])),
  ];
  return (
    <article aria-labelledby={id} className="rounded-card-lg border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <Cover id={c.person.id} name={name} variant="tile" className="size-14 rounded-full" />
        <div className="min-w-0">
          <p className="text-meta text-muted">{days > 0 ? `Connected ${plural(days, "day")}` : "Connected today"}</p>
          <h3 id={id} className="break-words font-display text-title">
            <Link href={`/connections/${c.id}`} className="inline-block min-h-6 underline-offset-2 hover:underline">{name}</Link>
          </h3>
        </div>
      </div>
      <ol className="relative mt-3 space-y-1.5">
        <span aria-hidden className="timeline-rail absolute bottom-2 left-[5px] top-2 w-0.5" />
        {points.map(([text, reached], i) => (
          <li key={i} className="relative break-words pl-6">
            <span aria-hidden className={cx("absolute left-0 top-1.5 size-3 rounded-full border-2", reached ? "border-surface bg-base-1" : "border-line-strong bg-surface")} />
            {text}
          </li>
        ))}
      </ol>
      {counts && <p className="mt-3 font-semibold">{counts}</p>}
      {days >= FOURTEEN_DAYS && !first?.reported_by_me && !blockedByMe && (
        <p className="mt-2 text-muted">How did it go with {name}? Add your first check-in.</p>
      )}
      {!blockedByMe && (
        <div className="mt-3 flex flex-wrap gap-2">
          <LinkButton href={`/connections/${c.id}#prepare`}>Prepare<span className="sr-only"> to meet {name}</span></LinkButton>
          <LinkButton href={`/connections/${c.id}#write`}>Write a note<span className="sr-only"> about {name}</span></LinkButton>
        </div>
      )}
    </article>
  );
}
