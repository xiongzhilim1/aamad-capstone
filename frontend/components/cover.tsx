import { cx } from "./ui";

/**
 * Generated cover (ux.md §9.2, UX-026): decorative and deterministic from the record id alone.
 * Tone and motif carry no meaning; they never depend on the title, faith tag or community tag.
 */
const TONES = ["forest", "cream", "brick", "ochre"] as const;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // Final mix: ids that differ only in the last digit should still look different.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The first letters of the first two words that start with a letter. */
export function initials(name: string) {
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  const main = words.filter((w) => !/^(the|for|and|with|your|of|in|a|an)$/i.test(w));
  return (main.length ? main : words).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
}

function Motif({ kind }: { kind: number }) {
  switch (kind) {
    case 0: // rings
      return <g fill="none" stroke="currentColor" strokeWidth={10}>{[60, 110, 160, 210, 260].map((r) => <circle key={r} cx={330} cy={330} r={r} />)}</g>;
    case 1: // doorways
      return <g fill="currentColor">{[0, 1, 2, 3].map((i) => <path key={i} d={`M${20 + i * 95} 400 V300 a40 40 0 0 1 80 0 V400 Z`} />)}</g>;
    case 2: // hills: one path, so overlapping shapes cannot exceed the 25% opacity
      return <path fill="currentColor" d="M0 290 C80 230 150 300 220 250 S340 200 400 240 V400 H0Z" />;
    default: // sun
      return (
        <g fill="currentColor" stroke="currentColor" strokeLinecap="round">
          <circle cx={300} cy={320} r={70} stroke="none" />
          {Array.from({ length: 9 }, (_, i) => {
            const a = Math.PI + (i * Math.PI) / 8;
            const at = (r: number) => [300 + Math.cos(a) * r, 320 + Math.sin(a) * r].map((n) => Math.round(n));
            const [[x1, y1], [x2, y2]] = [at(95), at(150)];
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={9} />;
          })}
        </g>
      );
  }
}

const HERO_MONTH = new Intl.DateTimeFormat("en-GB", { month: "short" });
const HERO_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric" });

export function Cover({
  id, name, date, variant, muted, className, letters = "text-lead",
}: {
  id: string; name: string;
  /** Heroes of events show the date instead of initials. */
  date?: string;
  variant: "tile" | "card" | "poster" | "hero";
  /** Greyscale, for cancelled events. The status chip says so in words. */
  muted?: boolean;
  className?: string;
  /** Size of the initials on a tile. */
  letters?: string;
}) {
  const h = hash(id);
  const tone = TONES[h % TONES.length];
  const motif = (h >>> 8) % 4;
  // Hills fill the whole width of a hero; the other motifs sit at its right.
  const wideHills = variant === "hero" && motif === 2;
  return (
    <div
      aria-hidden
      data-cover={`${tone}-${motif}`}
      className={cx("relative isolate flex-none overflow-hidden font-display font-semibold leading-none", muted && "grayscale", className)}
      style={{ background: `var(--color-cover-${tone})`, color: `var(--color-cover-${tone}-ink)` }}
    >
      {variant !== "tile" && (
        <svg
          viewBox={wideHills ? "0 120 400 280" : "0 0 400 400"} preserveAspectRatio={wideHills ? "none" : "xMaxYMax slice"}
          className={cx("absolute bottom-0 right-0 -z-10 h-full", "w-full", variant === "hero" && !wideHills && "max-w-[520px]")}
          style={{ color: `var(--color-cover-${tone}-motif)`, opacity: 0.25 }}
        >
          <Motif kind={motif} />
        </svg>
      )}
      {variant === "tile" ? (
        <span className={cx("absolute inset-0 grid place-items-center", letters)}>{initials(name)}</span>
      ) : variant === "hero" && date ? (
        <span className="absolute bottom-4 left-4 md:bottom-6 lg:left-8">
          <span className="block text-title uppercase tracking-[0.12em]">{HERO_MONTH.format(new Date(date))}</span>
          <span className="block text-[3.5rem] leading-none md:text-[6rem]">{HERO_DAY.format(new Date(date))}</span>
        </span>
      ) : (
        <span className={cx("absolute", variant === "hero" ? "bottom-6 left-4 text-[4.5rem] md:text-[6rem] lg:left-8" : variant === "poster" ? "bottom-4 left-4 text-[3.5rem]" : "bottom-2.5 left-3 text-[1.75rem]")}>
          {initials(name)}
        </span>
      )}
    </div>
  );
}
