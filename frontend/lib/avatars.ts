/** The supplied gallery (ux.md §12.8). Made by scripts/make-avatars.mjs; any other number shows initials. */
const GALLERY = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 21, 22, 23, 24]);

export const avatarSrc = (n: number | null | undefined) =>
  n != null && GALLERY.has(n) ? `/avatars/${String(n).padStart(2, "0")}.webp` : null;
