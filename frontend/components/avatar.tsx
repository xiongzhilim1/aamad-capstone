"use client";

import Image from "next/image";
import { useState } from "react";
import { avatarSrc } from "@/lib/avatars";
import { Cover } from "./cover";
import { cx } from "./ui";

/**
 * A round picture: the avatar the record has, otherwise the generated cover with initials (ux.md §12.7,
 * UX-063). Always decorative, because the name is beside it. Only the stored number is read, never
 * another field (MN-025).
 */
export function Avatar({ id, name, avatar, size }: { id: string; name: string; avatar?: number | null; size: "letter" | "chip" }) {
  const [failed, setFailed] = useState(false);
  const src = avatarSrc(avatar);
  const box = size === "letter" ? "size-24" : "size-8";
  if (src && !failed) {
    // Small, already compressed and cropped, so the optimiser is skipped.
    return (
      <Image
        src={src} alt="" width={96} height={96} unoptimized loading="eager" onError={() => setFailed(true)}
        className={cx("flex-none rounded-full border border-line object-cover", box)}
      />
    );
  }
  return <Cover id={id} name={name} variant="tile" className={cx("rounded-full", box)} letters={size === "letter" ? "text-h1" : "text-meta"} />;
}
