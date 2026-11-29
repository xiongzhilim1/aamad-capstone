"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Next.js can keep a page it navigates away from mounted and hidden (Cache Components, React
 * Activity), DOM and state included. It keeps the Connections list, where an opened Past entry would
 * leave note text in the document of other screens and an ended connection would show for a moment.
 * (It dropped the person page when checked on 16.4.6; that page resets too, so it does not depend on it.)
 * The cleanup runs on hide and on unmount only, so the screen starts over on the next visit.
 */
export function ResetOnHide({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((n) => n + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
