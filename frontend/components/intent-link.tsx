"use client";

import Link from "next/link";
import { useState, type ComponentProps, type ComponentType } from "react";

type LinkProps = ComponentProps<typeof Link>;
/** `Link`, or a component that takes the same props. */
export type LinkLike = ComponentType<LinkProps>;

/**
 * A link that prefetches only once the person turns to it: the pointer moves over it, the keyboard
 * reaches it, or it is touched. Showing it sends nothing (AC-042, QA-007). Key it, or what holds it,
 * by what it shows, so the next card starts again.
 */
export function IntentLink({ link: Base = Link, ...props }: Omit<LinkProps, "prefetch" | "onMouseMove" | "onFocus" | "onTouchStart"> & { link?: LinkLike }) {
  const [intent, setIntent] = useState(false);
  const turnTo = () => setIntent(true);
  return (
    <Base
      {...props}
      prefetch={intent ? undefined : false}
      // Not mouseenter: that also fires when the link appears under a still pointer. Some browsers then
      // send a mousemove as well, which has no distance.
      onMouseMove={(e) => { if (e.movementX || e.movementY) turnTo(); }}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) turnTo(); }}
      onTouchStart={turnTo}
    />
  );
}
