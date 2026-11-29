"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui";

/**
 * Asks before unsaved text is lost (UX-046): in-app links and the rail's Sign out get a dialog,
 * closing or reloading the tab gets the browser's own warning. Browser Back is not covered.
 */
export function useUnsavedGuard(unsaved: "note" | "item" | "catch-up" | null, discard: () => void) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);
  /** Set once the person chose Leave, so the click that follows goes through. */
  const allowed = useRef(false);

  useEffect(() => {
    if (!unsaved) return;
    allowed.current = false;
    const onClick = (e: MouseEvent) => {
      if (allowed.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = (e.target as Element | null)?.closest?.<HTMLElement>("a[href], [data-leaves-page]");
      if (!target) return;
      if (target instanceof HTMLAnchorElement) {
        const url = new URL(target.href, location.href);
        const samePage = url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;
        if (target.target === "_blank" || target.hasAttribute("download") || samePage) return;
        e.preventDefault();
        e.stopPropagation();
        setLeaving({ go: () => (url.origin === location.origin ? router.push(url.pathname + url.search + url.hash) : location.assign(url.href)) });
      } else {
        e.preventDefault();
        e.stopPropagation();
        setLeaving({ go: () => target.click() });
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    // On window, in the capture phase: before React, so before the router sees the click.
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [unsaved, router]);

  return (
    <ConfirmDialog
      open={leaving !== null} onClose={() => setLeaving(null)} title={`Leave without saving this ${unsaved ?? "note"}?`}
      cancelLabel="Keep writing" confirmLabel="Leave"
      onConfirm={() => {
        allowed.current = true;
        setLeaving(null);
        discard();
        leaving?.go();
      }}
    >
      <p>{unsaved === "catch-up" ? "Your answers aren't saved anywhere." : "Your text isn't saved anywhere."}</p>
    </ConfirmDialog>
  );
}
