"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EntryButton, goneIsFine, refusal, SaveProblem, useDirty } from "@/components/journal";
import { Banner, Button, Card, ConfirmDialog, Field, Select, TextInput } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { CatchUp, Connection } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { focusIfLost } from "@/lib/focus-after";
import { atLocalDay, formatLongDay, localToday } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction } from "@/lib/use-query";
import type { Mark } from "./journal";

const PAGE = 5;
const rated = (r: number | null) => (r === null ? "" : `${r} of 5`);
/** Newest first; an entry with no date comes last. */
const ordered = (rows: CatchUp[]) => [...rows].sort((a, b) => (b.on_date ?? "").localeCompare(a.on_date ?? ""));

/** Catch-up log (ux.md §11): one button, then the reader's own entries. Only they see them (CR-029). */
export function CatchUps({ connection, onChange, mark, canNote }: {
  connection: Connection; onChange: (next: CatchUp[]) => void; mark: Mark; canNote: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [offerNote, setOfferNote] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const refocus = useRef<"toggle" | "heading" | null>(null);
  const focusShown = useRef<string | null>(null);
  const rows = connection.catch_ups;
  const name = connection.person.display_name;

  useEffect(() => {
    if (refocus.current === "toggle") toggle.current?.focus();
    if (refocus.current === "heading") heading.current?.focus();
    refocus.current = null;
  }, [open, rows]);
  useEffect(() => {
    if (focusShown.current) document.getElementById(`catch-up-${focusShown.current}`)?.focus();
    focusShown.current = null;
  }, [shown]);

  const add = async (body: Body) => {
    const row = await api.addCatchUp(connection.id, body);
    onChange(ordered([row, ...rows]));
    toast("Catch-up saved.");
    refocus.current = "toggle";
    setOpen(false);
    setOfferNote(true);
  };
  const edit = async (id: string, body: Body) => {
    const row = await api.editCatchUp(connection.id, id, body);
    onChange(ordered(rows.map((r) => (r.id === id ? row : r))));
    toast("Catch-up saved.");
  };
  const remove = async (id: string) => {
    await goneIsFine(api.deleteCatchUp(connection.id, id));
    refocus.current = "heading";
    onChange(rows.filter((r) => r.id !== id));
    toast("Catch-up deleted.");
  };

  return (
    <Card>
      <section aria-labelledby="catch-ups" className="space-y-3">
        <div>
          <h2 id="catch-ups" ref={heading} tabIndex={-1} className="text-title">Catch-ups</h2>
          <p className="text-muted">Only you can see your log. It only counts towards anonymous totals. No conversation details are asked for.</p>
        </div>
        <Button ref={toggle} aria-expanded={open} aria-controls="catch-up-form" onClick={() => { setOpen((o) => !o); setOfferNote(false); }}>
          <Plus aria-hidden size={18} /> Log a catch-up
        </Button>
        <div id="catch-up-form">
          {open && (
            <CatchUpForm name={name} onSave={add} onCancel={() => { refocus.current = "toggle"; setOpen(false); }} onDirty={mark("new-catch-up", "catch-up")} />
          )}
        </div>
        {offerNote && canNote && (
          <p>
            Want to note something down?{" "}
            <button type="button" className="min-h-8 underline underline-offset-2" onClick={() => { setOfferNote(false); document.querySelector<HTMLElement>("[data-note-box]")?.focus(); }}>Write a note</button>
          </p>
        )}
        {rows.length === 0 ? (
          <p className="text-muted">Nothing logged yet.</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {rows.slice(0, shown).map((row) => (
              <Entry key={row.id} row={row} name={name} onSave={(b) => edit(row.id, b)} onDelete={() => remove(row.id)} onDirty={mark(row.id, "catch-up")} />
            ))}
          </ul>
        )}
        {rows.length > shown && (
          <Button onClick={() => { focusShown.current = rows[shown].id; setShown(shown + PAGE); }}>Show older catch-ups</Button>
        )}
      </section>
    </Card>
  );
}

type Body = { on_date: string; rating: number | null };

function CatchUpForm({ name, initial, onSave, onCancel, onDirty }: {
  name: string; initial?: CatchUp; onSave: (body: Body) => Promise<void>; onCancel: () => void; onDirty: (dirty: boolean) => void;
}) {
  const action = useAction();
  const today = localToday(useNow());
  const [start] = useState(() => ({ date: initial ? initial.on_date ?? "" : today, rating: initial?.rating ? String(initial.rating) : "" }));
  const [date, setDate] = useState(start.date);
  const [rating, setRating] = useState(start.rating);
  const first = useRef<HTMLInputElement>(null);
  const changed = date !== start.date || rating !== start.rating;
  const future = date > today;
  useDirty(changed, onDirty);
  useEffect(() => { first.current?.focus(); }, []);

  const save = async () => {
    if (action.pending) return;
    const ok = await action.run("save", async () => (await onSave({ on_date: date, rating: rating ? Number(rating) : null }), true));
    if (!ok) focusIfLost(first.current);
  };
  return (
    <div className="space-y-3 rounded-card border border-line p-3">
      <Field label="When did you meet?" error={future ? "Choose today or an earlier date." : refusal(action.error)}>
        {(p) => <TextInput {...p} ref={first} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}
      </Field>
      <Field label="How useful was it?" optional>
        {(p) => (
          <Select {...p} value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">Prefer not to say</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} of 5</option>)}
          </Select>
        )}
      </Field>
      <SaveProblem error={action.error} what="catch-up" name={name} onRetry={save} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} busy={action.pending !== null} disabled={!date || future || (!!initial && !changed) || action.error?.notFound}>
          {initial ? "Save changes" : "Save catch-up"}
        </Button>
        <Button variant="quiet" onClick={onCancel} disabled={action.pending !== null}>Cancel</Button>
      </div>
    </div>
  );
}

function Entry({ row, name, onSave, onDelete, onDirty }: {
  row: CatchUp; name: string; onSave: (body: Body) => Promise<void>; onDelete: () => Promise<void>; onDirty: (dirty: boolean) => void;
}) {
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const remove = useAction();
  const edit = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const day = row.on_date ? formatLongDay(atLocalDay(row.on_date), now) : "Date not recorded";
  const label = row.on_date ? `catch-up on ${day}` : "catch-up with no date";
  const close = useCallback(() => setEditing(false), []);

  useEffect(() => {
    if (!editing && refocus.current) edit.current?.focus();
    refocus.current = editing;
  }, [editing]);

  const confirmDelete = async () => {
    const ok = await remove.run("delete", async () => (await onDelete(), true));
    if (ok) setAsking(false);
  };
  return (
    <li className="py-1">
      {editing ? (
        <CatchUpForm name={name} initial={row} onCancel={close} onDirty={onDirty} onSave={async (b) => { await onSave(b); close(); }} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p id={`catch-up-${row.id}`} tabIndex={-1} className="py-2">{[day, rated(row.rating)].filter(Boolean).join(" · ")}</p>
          <div className="flex">
            <EntryButton ref={edit} label={`Edit ${label}`} onClick={() => setEditing(true)}>Edit</EntryButton>
            <EntryButton label={`Delete ${label}`} onClick={() => { remove.clearError(); setAsking(true); }}>Delete</EntryButton>
          </div>
        </div>
      )}
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={confirmDelete} busy={remove.pending !== null}
        title="Delete this catch-up?" cancelLabel="Keep catch-up" confirmLabel="Delete catch-up">
        <p>It can&apos;t be brought back.</p>
        {remove.error && (
          <Banner tone="error" action={<Button autoFocus onClick={confirmDelete}>Retry</Button>}>Couldn&apos;t delete your catch-up. Nothing changed.</Banner>
        )}
      </ConfirmDialog>
    </li>
  );
}
