"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  EntryButton, goneIsFine, ITEM_LIMIT, ITEM_MAX, ITEM_TOO_LONG, ItemText, NOTE_LIMIT, NOTE_MAX, NoteBox, NoteEntry, noteDate,
  noteHeadingId, refusal, SaveProblem, textLength, useDirty,
} from "@/components/journal";
import { Banner, Button, Card, ErrorBanner, Field, TextInput } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { JournalItem, JournalNote, JournalPage } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { focusIfLost } from "@/lib/focus-after";
import { formatDay, formatLongDay, plural } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { useAction, useQuery } from "@/lib/use-query";
import { useUnsavedGuard } from "@/lib/use-unsaved-guard";

type Change = (page: JournalPage) => JournalPage;

/** My notes and items for one connection, changed in place after each save. */
export function useJournal(connectionId: string) {
  const { data, error, reload, setData } = useQuery(`journal:${connectionId}`, () => api.getJournal(connectionId));
  const latest = useRef<JournalPage | undefined>(undefined);
  useEffect(() => { latest.current = data; }, [data]);
  const [version, setVersion] = useState(0);
  const change = useCallback((fn: Change) => {
    if (!latest.current) return;
    const next = fn(latest.current);
    latest.current = next;
    setData(next);
    setVersion((v) => v + 1);
  }, [setData]);
  return { data, error, reload, change, version };
}
export type JournalState = ReturnType<typeof useJournal>;

/** Open items oldest first, then done items, most recently done first: the server's order. */
const ordered = (items: JournalItem[]) => [
  ...items.filter((i) => !i.done).sort((a, b) => a.created_at.localeCompare(b.created_at)),
  ...items.filter((i) => i.done).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")),
];

export type Unsaved = "note" | "item" | "catch-up";
export type Mark = (key: string, kind: Unsaved) => (on: boolean) => void;

/** Which texts and answers on the page are unsaved, and the prompt before they are lost. */
export function useUnsaved() {
  const [dirty, setDirty] = useState<Record<string, Unsaved | null>>({});
  const [round, setRound] = useState(0);
  const mark = useCallback<Mark>((key, kind) => (on) => setDirty((prev) => ({ ...prev, [key]: on ? kind : null })), []);
  const kinds = Object.values(dirty).filter((k) => k !== null);
  const guard = useUnsavedGuard(kinds.includes("note") ? "note" : kinds[0] ?? null, () => setRound((r) => r + 1));
  return { mark, guard, round };
}

export function Journal({ connectionId, name, journal, logged, mark, round }: {
  connectionId: string; name: string; journal: JournalState;
  /** Changes when a catch-up does, so an open prep card follows. */
  logged: number;
  mark: Mark;
  /** Changes when unsaved text is thrown away. */
  round: number;
}) {
  const { data } = journal;
  if (data?.hidden_by_my_block) {
    return (
      <Banner live={false}>
        You blocked {name}, so your notes about them are hidden.{" "}
        <Link href="/connections#blocked" className="underline underline-offset-2">Unblock to see them again.</Link>
      </Banner>
    );
  }
  return (
    <div key={round} className="space-y-6">
      {(data || journal.error) && <Prepare connectionId={connectionId} name={name} version={journal.version + logged} />}
      <Notes connectionId={connectionId} name={name} journal={journal} mark={mark} />
      {data && <Items connectionId={connectionId} name={name} page={data} change={journal.change} mark={mark} />}
    </div>
  );
}

// --- Prepare: the template card (US-028) ---

/** "Prepare" and "Write a note" on the list come here with #prepare or #write, used once. */
function takeHash(hash: string) {
  if (window.location.hash !== hash) return false;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
}

function Prepare({ connectionId, name, version }: { connectionId: string; name: string; version: number }) {
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Through the button, so there is one way to open the card.
    if (takeHash("#prepare")) toggle.current?.click();
  }, []);
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);
  return (
    <section aria-label="Prepare">
      <Button ref={toggle} aria-expanded={open} aria-controls="prep-card" onClick={() => setOpen((o) => !o)}>Prepare for our next meet-up</Button>
      <div id="prep-card">
        {open && (
          <Card className="mt-3">
            <h2 ref={heading} tabIndex={-1} className="font-display text-title">Before you meet {name}</h2>
            <PrepCardBody connectionId={connectionId} version={version} />
          </Card>
        )}
      </div>
    </section>
  );
}

function PrepCardBody({ connectionId, version }: { connectionId: string; version: number }) {
  const { data, error, reload } = useQuery(`prep:${connectionId}`, () => api.getPrepCard(connectionId));
  const now = useNow();
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);
  if (error) return <div className="mt-3"><ErrorBanner error={error} what="put the card together" onRetry={reload} /></div>;
  if (!data) return <SkeletonLines label="Loading the card" />;

  const readNote = (id: string) => document.getElementById(noteHeadingId(id))?.focus();
  return (
    <div className="mt-3 space-y-4">
      {data.sections.map((s) => {
        const own = s.entries.filter((e) => e.label);
        const rest = s.entries.filter((e) => !e.label);
        const section = (
          <section key={s.key} aria-labelledby={`prep-${s.key}`}>
            <h3 id={`prep-${s.key}`} className="text-body">{s.key === "open_items" ? "Open items" : s.title}</h3>
            {s.key === "notes" ? (
              s.entries.map((e, i) => (
                <figure key={i} className="mt-2 border-l-[3px] border-base-1 pl-3">
                  <blockquote dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{e.text}</blockquote>
                  <figcaption className="text-meta text-muted">
                    {e.label}{e.noted_at && `, ${formatLongDay(e.noted_at, now)}`}
                    {e.cut && e.note_id && (
                      <> · <EntryButton className="min-h-8" label={`Read in full: your note from ${e.noted_at ? formatLongDay(e.noted_at, now) : "before"}`} onClick={() => readNote(e.note_id!)}>Read in full</EntryButton></>
                    )}
                  </figcaption>
                </figure>
              ))
            ) : s.key === "open_items" ? (
              <>
                <EntryList entries={s.entries} />
                {s.more > 0 && <p className="mt-1 text-muted">and {s.more} more below</p>}
              </>
            ) : s.key === "last_time" ? s.entries.map((e, i) => <p key={i}>{e.text}</p>) : <EntryList entries={rest} />}
          </section>
        );
        // Questions built on the reader's own items stay marked as theirs, apart from the others (MN-021).
        return s.key === "questions" && own.length > 0 ? (
          <Fragment key={s.key}>
            <section aria-labelledby="prep-own">
              <h3 id="prep-own" className="text-body">{own[0].label}</h3>
              <EntryList entries={own} />
            </section>
            {section}
          </Fragment>
        ) : section;
      })}
      {data.empty_note && <p>{data.empty_note}</p>}
      <p className="border-t border-line pt-2 text-meta text-muted">{data.footer}</p>
    </div>
  );
}

const EntryList = ({ entries }: { entries: { text: string }[] }) => (
  <ul className="mt-1 list-disc space-y-1 pl-5">
    {entries.map((e, i) => <li key={i} dir="auto" className="[overflow-wrap:anywhere]">{e.text}</li>)}
  </ul>
);

const SkeletonLines = ({ label }: { label: string }) => (
  <div role="status" aria-label={label} className="mt-3">
    <div aria-hidden className="pc-skeleton my-2 h-3 w-2/5 rounded-md" />
    <div aria-hidden className="pc-skeleton my-2 h-3 w-11/12 rounded-md" />
    <div aria-hidden className="pc-skeleton my-2 h-3 w-3/4 rounded-md" />
  </div>
);

// --- Your notes ---

const PAGE = 10;

function Notes({ connectionId, name, journal, mark }: { connectionId: string; name: string; journal: JournalState; mark: Mark }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useCallback(() => heading.current?.focus(), []);
  return (
    <Card>
      <section aria-labelledby="notes" className="space-y-3">
        <h2 id="notes" ref={heading} tabIndex={-1} className="flex items-center gap-2 text-title"><Lock aria-hidden size={18} /> Your notes</h2>
        {journal.data ? (
          <NotesBody connectionId={connectionId} name={name} page={journal.data} change={journal.change} mark={mark} onGone={focusHeading} />
        ) : journal.error ? (
          <ErrorBanner error={journal.error} what="load your notes" onRetry={journal.reload} />
        ) : (
          <SkeletonLines label="Loading your notes" />
        )}
      </section>
    </Card>
  );
}

function NotesBody({ connectionId, name, page, change, mark, onGone }: {
  connectionId: string; name: string; page: JournalPage; change: (fn: Change) => void; mark: Mark; onGone: () => void;
}) {
  const toast = useToast();
  const now = useNow();
  const action = useAction();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [focusId, setFocusId] = useState<string | null>(null);
  const refocus = useRef(false);
  const { notes } = page;
  const n = textLength(text);
  const full = notes.length >= NOTE_LIMIT;
  useDirty(n > 0, mark("new-note", "note"));

  useEffect(() => {
    if (takeHash("#write")) box.current?.focus();
  }, []);
  useEffect(() => {
    if (focusId) document.getElementById(noteHeadingId(focusId))?.focus();
  }, [focusId]);

  const save = async () => {
    if (action.pending) return;
    const note = await action.run("save", () => api.addNote(connectionId, text));
    if (note) {
      change((p) => ({ ...p, notes: [note, ...p.notes], totals: { ...p.totals, notes: p.totals.notes + 1 } }));
      setText("");
      toast("Note saved.");
    }
    // The button was disabled while saving, so focus needs a place to go either way.
    focusIfLost(box.current);
  };
  const edit = async (note: JournalNote, next: string) => {
    const saved = await api.editNote(connectionId, note.id, next);
    change((p) => ({ ...p, notes: p.notes.map((x) => (x.id === saved.id ? saved : x)) }));
    toast("Note saved.");
  };
  const remove = async (note: JournalNote) => {
    await goneIsFine(api.deleteNote(connectionId, note.id));
    change((p) => ({ ...p, notes: p.notes.filter((x) => x.id !== note.id), totals: { ...p.totals, notes: Math.max(0, p.totals.notes - 1) } }));
    toast("Note deleted.");
    refocus.current = true;
  };
  useEffect(() => {
    // Only now: while its dialog was open, nothing behind it could take focus.
    if (refocus.current) onGone();
    refocus.current = false;
  }, [notes, onGone]);

  return (
    <>
      <div className="text-body">
        <p>
          Only you can see this in the app. Notes are encrypted before they&apos;re stored. The people who run the service hold the
          key, so please don&apos;t write anything here you must keep secret.
        </p>
        <p>Never used for matching or suggestions.</p>
      </div>
      <NoteBox
        ref={box} label="What do you want to remember?" main value={text} onChange={setText} readOnly={action.pending !== null}
        error={refusal(action.error) ?? (full && n > 0 ? `You've reached ${NOTE_LIMIT} notes about ${name}. Delete one to add another.` : undefined)}
      />
      <SaveProblem error={action.error} what="note" name={name} onRetry={save} />
      <Button variant="primary" onClick={save} busy={action.pending !== null} disabled={n === 0 || n > NOTE_MAX || full || action.error?.notFound}>Save note</Button>
      {notes.length === 0 ? (
        <p className="text-muted">Nothing here yet. Two lines after you meet is plenty.</p>
      ) : (
        <div>
          {notes.slice(0, shown).map((note) => (
            <NoteEntry key={note.id} note={note} date={noteDate(note, notes, now)} name={name} now={now}
              onSave={(next) => edit(note, next)} onDelete={() => remove(note)} onDirty={mark(note.id, "note")} />
          ))}
          {notes.length > shown && (
            <Button onClick={() => { setFocusId(notes[shown].id); setShown(shown + PAGE); }}>Show older notes</Button>
          )}
        </div>
      )}
    </>
  );
}

// --- Open items ---

function Items({ connectionId, name, page, change, mark }: {
  connectionId: string; name: string; page: JournalPage; change: (fn: Change) => void; mark: Mark;
}) {
  const toast = useToast();
  const action = useAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const { items } = page;
  const openCount = items.filter((i) => !i.done).length;
  const n = textLength(text);
  const full = openCount >= ITEM_LIMIT;
  useDirty(n > 0, mark("new-item", "item"));

  const add = async () => {
    if (action.pending || n === 0 || n > ITEM_MAX || full || action.error?.notFound) return;
    const item = await action.run("add", () => api.addItem(connectionId, text));
    if (item) {
      change((p) => ({ ...p, items: ordered([...p.items, item]), totals: { ...p.totals, items: p.totals.items + 1 } }));
      setText("");
      toast("Item added.");
    }
    focusIfLost(input.current);
  };
  const put = async (item: JournalItem, body: { text: string; done: boolean }) => {
    const saved = await api.editItem(connectionId, item.id, body);
    change((p) => ({ ...p, items: ordered(p.items.map((x) => (x.id === saved.id ? saved : x))) }));
  };
  const remove = async (item: JournalItem) => {
    await goneIsFine(api.deleteItem(connectionId, item.id));
    change((p) => ({ ...p, items: p.items.filter((x) => x.id !== item.id), totals: { ...p.totals, items: Math.max(0, p.totals.items - 1) } }));
    toast("Item deleted.");
    focusIfLost(heading.current);
  };

  return (
    <Card>
      <section aria-labelledby="items" className="space-y-3">
        <h2 id="items" ref={heading} tabIndex={-1} className="text-title">Open items</h2>
        <p role="status" className="sr-only">{openCount > 0 ? plural(openCount, "open item") : ""}</p>
        {items.length === 0 ? (
          <p className="text-muted">Nothing to follow up.</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <ItemRow key={item.id} item={item} name={name} onPut={(body) => put(item, body)} onDelete={() => remove(item)} onDirty={mark(item.id, "item")} />
            ))}
          </ul>
        )}
        <Field label="Add an open item" error={
          n > ITEM_MAX ? ITEM_TOO_LONG
            : refusal(action.error) ?? (full && n > 0 ? `You have ${ITEM_LIMIT} open items with ${name}. Finish or delete one first.` : undefined)
        }>
          {(p) => (
            <div className="flex gap-2">
              <TextInput {...p} ref={input} dir="auto" autoComplete="off" value={text} readOnly={action.pending !== null}
                onChange={(e) => setText(e.target.value)} onKeyDown={onEnter(add)} className="min-w-0 flex-1" />
              <Button onClick={add} busy={action.pending !== null} disabled={n === 0 || n > ITEM_MAX || full || action.error?.notFound}>Add</Button>
            </div>
          )}
        </Field>
        <SaveProblem error={action.error} what="item" name={name} onRetry={add} />
      </section>
    </Card>
  );
}

/** Enter adds, but not while an input method is still composing (Chinese typing). */
const onEnter = (run: () => void) => (e: KeyboardEvent) => {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
  e.preventDefault();
  run();
};

function ItemRow({ item, name, onPut, onDelete, onDirty }: {
  item: JournalItem; name: string; onPut: (body: { text: string; done: boolean }) => Promise<void>; onDelete: () => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const [wanted, setWanted] = useState<boolean | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const back = useRef<"tick" | "edit" | null>(null);
  const text = item.text ?? "";
  const pending = action.pending !== null;

  useEffect(() => {
    // A ticked row moves in the list, and an edit swaps its controls: either can drop focus.
    if (back.current === "tick") focusIfLost(box.current);
    if (back.current === "edit" && !editing) edit.current?.focus();
    if (!editing) back.current = null;
  }, [item.done, editing]);

  const tick = async (done: boolean) => {
    if (pending) return;
    setWanted(done);
    back.current = "tick";
    await action.run("tick", () => onPut({ text, done }));
    setWanted(null);
  };
  const remove = async () => {
    if (!pending) await action.run("delete", onDelete);
  };

  if (editing) {
    return (
      <li className="py-2">
        <ItemEditor text={text} name={name} onDirty={onDirty} onDone={() => { back.current = "edit"; setEditing(false); }}
          onSave={(next) => onPut({ text: next, done: item.done })} />
      </li>
    );
  }
  const id = `item-${item.id}`;
  const short = text.length > 60 ? `${text.slice(0, 60)}…` : text;
  return (
    <li className="py-1">
      <div className="flex flex-wrap items-center gap-x-3">
        {item.unreadable ? (
          <p className="min-w-0 flex-1 basis-3/5 py-2"><ItemText item={item} /></p>
        ) : (
          <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 basis-3/5 cursor-pointer items-center gap-3 py-1">
            <input ref={box} id={id} type="checkbox" checked={wanted ?? item.done} onChange={(e) => tick(e.target.checked)} aria-busy={pending || undefined} className="size-6 flex-none accent-base-1" />
            <span className="min-w-0"><ItemText item={item} /></span>
          </label>
        )}
        <div className="flex">
          {!item.unreadable && <EntryButton ref={edit} label={`Edit item: ${short}`} onClick={() => setEditing(true)}>Edit</EntryButton>}
          <EntryButton label={item.unreadable ? `Delete item from ${formatDay(item.created_at)}` : `Delete item: ${short}`} aria-disabled={pending || undefined} onClick={remove}>Delete</EntryButton>
        </div>
      </div>
      <RowProblem action={action} name={name} />
    </li>
  );
}

/** A tick or a delete that failed. There is no typed text to keep, so nothing is said about text. */
function RowProblem({ action, name }: { action: ReturnType<typeof useAction>; name: string }) {
  if (!action.error) return null;
  const refused = refusal(action.error);
  if (refused) return <Banner tone="error">{refused}</Banner>;
  if (action.error.notFound) return <SaveProblem error={action.error} what="item" name={name} onRetry={() => {}} />;
  return <Banner tone="error">Couldn&apos;t change this item. Nothing was lost; please try again.</Banner>;
}

function ItemEditor({ text: initial, name, onSave, onDone, onDirty }: {
  text: string; name: string; onSave: (text: string) => Promise<void>; onDone: () => void; onDirty: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const action = useAction();
  const [text, setText] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const n = textLength(text);
  const changed = text !== initial;
  useDirty(changed, onDirty);
  useEffect(() => { input.current?.focus(); }, []);
  const save = async () => {
    if (action.pending || !changed || n === 0 || n > ITEM_MAX || action.error?.notFound) return;
    const ok = await action.run("save", async () => (await onSave(text), true));
    if (ok) {
      toast("Item saved.");
      onDone();
    } else focusIfLost(input.current);
  };
  return (
    <div className="space-y-2">
      <Field label="Your open item" error={n > ITEM_MAX ? ITEM_TOO_LONG : refusal(action.error)}>
        {(p) => <TextInput {...p} ref={input} dir="auto" autoComplete="off" value={text} readOnly={action.pending !== null} onChange={(e) => setText(e.target.value)} onKeyDown={onEnter(save)} />}
      </Field>
      <SaveProblem error={action.error} what="item" name={name} onRetry={save} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} busy={action.pending !== null} disabled={!changed || n === 0 || n > ITEM_MAX || action.error?.notFound}>Save changes</Button>
        <Button variant="quiet" onClick={onDone} disabled={action.pending !== null}>Cancel</Button>
      </div>
    </div>
  );
}
