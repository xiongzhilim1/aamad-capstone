"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner, Button, ConfirmDialog } from "@/components/ui";
import { api } from "@/lib/api/client";
import { useToast } from "@/lib/app-context";
import { focusAfterNavigation } from "@/lib/focus-after";
import { plural } from "@/lib/format";
import { useAction } from "@/lib/use-query";
import type { JournalState } from "./journal";

/** "Your 3 notes and 3 items about Lily, done ones included, will be deleted." */
function deletes(name: string, totals: { notes: number; items: number } | undefined) {
  // Counts unknown (the journal could not be loaded): still say what happens, without a number.
  if (!totals) return `Your notes and items about ${name}, done ones included, will be deleted.`;
  const { notes, items } = totals;
  if (notes + items === 0) return null;
  const what = [notes > 0 && plural(notes, "note"), items > 0 && plural(items, "item")].filter(Boolean).join(" and ");
  return `Your ${what} about ${name}${items > 0 ? ", done ones included," : ""} will be deleted.`;
}

export function EndConnection({ connectionId, name, journal }: { connectionId: string; name: string; journal: JournalState }) {
  const router = useRouter();
  const toast = useToast();
  const action = useAction();
  const [open, setOpen] = useState(false);

  const end = async () => {
    const ok = await action.run("end", async () => (await api.endConnection(connectionId), true));
    if (!ok) return;
    setOpen(false);
    toast(`You and ${name} are no longer connected.`);
    focusAfterNavigation("connections-title");
    router.replace("/connections");
  };
  const busy = action.pending !== null;
  // Totals, not the lists: they stay true while my own block hides the notes.
  const notes = deletes(name, journal.error ? undefined : journal.data?.totals);

  return (
    <div className="border-t border-line pt-6">
      <Button variant="danger" onClick={() => { action.clearError(); journal.reload(); setOpen(true); }}>End this connection</Button>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} onConfirm={end} title={`End your connection with ${name}?`}
        cancelLabel="Keep connection" confirmLabel="End connection" busy={busy} busyLabel="Ending…">
        <ul className="list-disc space-y-1 pl-5">
          {notes && <li>{notes}</li>}
          <li>Contact sharing ends both ways. Details already seen can&apos;t be unseen.</li>
          <li>Your catch-up dates and ratings are deleted too.</li>
          <li>{name} won&apos;t get a message, but you&apos;ll no longer be in their connections. Anything they wrote for themselves stays with them.</li>
          <li>This can&apos;t be undone. You can send a new request later.</li>
        </ul>
        {action.error && (
          <Banner tone="error" action={<Button autoFocus onClick={end}>Retry</Button>}>Couldn&apos;t end the connection. Nothing changed.</Banner>
        )}
      </ConfirmDialog>
    </div>
  );
}
