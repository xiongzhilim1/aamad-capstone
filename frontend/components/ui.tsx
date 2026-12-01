"use client";

import Link from "next/link";
import {
  ArrowLeft, Check, CircleAlert, Eye, Info, Lock, TriangleAlert, X,
} from "lucide-react";
import {
  useEffect, useId, useRef,
  type ButtonHTMLAttributes, type ComponentProps, type KeyboardEvent, type ReactNode, type Ref,
} from "react";
import type { ApiError } from "@/lib/api/http";
import type { Visibility } from "@/lib/api/types";

/** Approved component inventory from ux.md §4. Colours come only from tokens.css. */

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

// --- Button ---

type Variant = "primary" | "secondary" | "quiet" | "danger";
const BUTTON_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-body font-semibold transition-colors disabled:cursor-not-allowed";
const BUTTON_VARIANT: Record<Variant, string> = {
  // The accent fill is reserved for the one primary action of a view.
  primary: "bg-accent text-on-accent hover:brightness-95 disabled:bg-line disabled:text-muted",
  secondary: "border-[1.5px] border-ink bg-transparent text-ink hover:bg-tint disabled:border-line-strong disabled:text-muted",
  quiet: "px-2 text-ink underline underline-offset-2 hover:bg-tint disabled:text-muted disabled:no-underline",
  danger: "border-[1.5px] border-danger bg-transparent text-danger hover:bg-tint disabled:border-line-strong disabled:text-muted",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  busy?: boolean;
  ref?: Ref<HTMLButtonElement>;
}
export function Button({ variant = "secondary", busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(BUTTON_BASE, BUTTON_VARIANT[variant], className)}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  variant = "secondary", className, ...rest
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...rest} className={cx(BUTTON_BASE, BUTTON_VARIANT[variant], className)} />;
}

// --- Chips ---

export function Chip({ children, tone = "tint" }: { children: ReactNode; tone?: "tint" | "outline" | "base" | "good" | "wait" | "stop" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-chip px-2.5 py-0.5 text-meta",
        tone === "tint" && "bg-tint text-ink",
        tone === "outline" && "border border-line-strong text-ink",
        tone === "base" && "bg-base-1 text-on-base-1",
        tone === "good" && "bg-good-surface text-good-ink",
        tone === "wait" && "bg-wait-surface text-wait-ink",
        tone === "stop" && "bg-stop-surface text-stop-ink",
      )}
    >
      {children}
    </span>
  );
}

export function FilterChip({
  pressed, onChange, children,
}: { pressed: boolean; onChange: (next: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cx(
        "inline-flex min-h-8 items-center gap-1 rounded-chip border px-3 py-1 text-left text-body",
        pressed ? "border-base-1 bg-base-1 text-on-base-1" : "border-line-strong bg-surface text-ink hover:bg-tint",
      )}
    >
      {pressed && <Check aria-hidden size={14} strokeWidth={2.5} />}
      {children}
    </button>
  );
}

// --- Banner: meaning is carried by icon and words, never colour alone ---

type BannerTone = "info" | "warning" | "error" | "success";
const BANNER: Record<BannerTone, { box: string; icon: typeof Info; label: string }> = {
  info: { box: "border-line bg-tint text-ink", icon: Info, label: "Note" },
  warning: { box: "border-warn-line bg-warn-surface text-warn-ink", icon: TriangleAlert, label: "Heads up" },
  error: { box: "border-danger bg-surface text-ink", icon: CircleAlert, label: "Problem" },
  success: { box: "border-success bg-surface text-ink", icon: Check, label: "Done" },
};

export function Banner({
  tone = "info", title, children, action, live = true, className,
}: { tone?: BannerTone; title?: string; children?: ReactNode; action?: ReactNode; live?: boolean; className?: string }) {
  const Icon = BANNER[tone].icon;
  return (
    <div
      role={live ? (tone === "error" ? "alert" : "status") : undefined}
      className={cx("flex items-start gap-3 rounded-card border px-3.5 py-3", BANNER[tone].box, className)}
    >
      <Icon
        aria-label={BANNER[tone].label}
        size={20}
        className={cx("mt-0.5 flex-none", tone === "error" && "text-danger", tone === "success" && "text-success")}
      />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-body">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

/** Failed save or load: says what failed, that nothing was lost, and offers a retry. */
export function ErrorBanner({ error, what, onRetry }: { error: ApiError; what: string; onRetry?: () => void }) {
  return (
    <Banner
      tone="error"
      title={`We couldn't ${what}.`}
      action={onRetry && <Button onClick={onRetry}>Try again</Button>}
    >
      <p>{error.message}</p>
      {error.fields.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {error.fields.map((f) => <li key={f.field}>{f.message}</li>)}
        </ul>
      )}
      {error.traceId && <p className="mt-1 text-meta text-muted">Reference: {error.traceId.slice(0, 8)}</p>}
    </Banner>
  );
}

/** Says what a choice does before the person makes it (ux.md, ideation J08). */
export function ConsequenceSummary({ title = "What this does", items }: { title?: string; items: ReactNode[] }) {
  return (
    <div className="rounded-card border border-line bg-tint px-3.5 py-3">
      <p className="text-meta font-semibold text-muted">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-body">
        {items.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    </div>
  );
}

// --- structure ---

export function PageHeader({ title, lede, action, headingId }: {
  title: string; lede?: ReactNode; action?: ReactNode;
  /** Makes the H1 a focus target, for screens that focus lands on after a change elsewhere. */
  headingId?: string;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      {/* From md the title block shrinks so an action stays on the right; on phones it wraps below. */}
      <div className={cx("min-w-0", !!action && "md:flex-1")}>
        <h1 id={headingId} tabIndex={headingId ? -1 : undefined} className="text-h1">{title}</h1>
        {lede && <p className="mt-1 max-w-2xl text-muted">{lede}</p>}
      </div>
      {action}
    </header>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div {...rest} className={cx("rounded-card border border-line bg-surface p-4", className)}>
      {children}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong bg-surface px-4 py-8 text-center">
      <h3 className="text-lead">{title}</h3>
      {children && <div className="mx-auto mt-1.5 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function SkeletonCards({ count = 3, label = "Loading" }: { count?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className={cx("grid gap-3", count > 1 && "md:grid-cols-2 xl:grid-cols-3")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className="rounded-card border border-line bg-surface p-4">
          <div className="pc-skeleton my-2 h-3 w-2/5 rounded-md" />
          <div className="pc-skeleton my-2 h-3 w-3/4 rounded-md" />
          <div className="pc-skeleton my-2 h-3 w-11/12 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/** Same shape as the events timeline: a line of text block and a cover square. */
export function TimelineSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 pl-6 md:pl-7">
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="flex gap-3 rounded-card-lg border border-line bg-surface p-3 pl-4">
          <div className="flex-1 py-1">
            <div className="pc-skeleton my-2 h-3 w-1/4 rounded-md" />
            <div className="pc-skeleton my-2 h-4 w-3/4 rounded-md" />
            <div className="pc-skeleton my-2 h-3 w-1/2 rounded-md" />
          </div>
          <div className="pc-skeleton size-20 rounded-cover md:size-28" />
        </div>
      ))}
    </div>
  );
}

/** Same shape as the circle poster grid. */
export function PosterSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="overflow-hidden rounded-card-lg border border-line bg-surface">
          <div className="pc-skeleton aspect-video" />
          <div className="p-4">
            <div className="pc-skeleton my-2 h-4 w-2/3 rounded-md" />
            <div className="pc-skeleton my-2 h-3 w-11/12 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Hero of an event or circle page: full-bleed cover with the back link on it (ux.md §9.4). */
export function Hero({ backHref, backLabel, children }: { backHref: string; backLabel: string; children?: ReactNode }) {
  return (
    <div className="relative -mx-4 -mt-5 lg:-mx-8 lg:-mt-7">
      {children}
      {/* The focus ring is drawn inside the pill: an accent ring on a forest or brick cover would not show. */}
      <Link href={backHref} className="absolute left-4 top-4 inline-flex min-h-11 items-center gap-1 rounded-chip bg-paper px-3.5 underline underline-offset-2 -outline-offset-4 lg:left-8">
        <ArrowLeft aria-hidden size={18} /> {backLabel}
      </Link>
    </div>
  );
}
export const HERO_SIZE = "h-[180px] w-full md:h-[260px]";

export function SectionLabel({ id, children }: { id?: string; children: ReactNode }) {
  return <h2 id={id} className="border-b border-line pb-1.5 text-meta font-semibold uppercase tracking-[0.12em] text-muted">{children}</h2>;
}

/** Boxed home for a page's main action (Registration, Membership). */
export function ActionCard({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-card-lg border border-line bg-surface">
      <h2 id={id} className="bg-base-2 px-4 py-2 text-meta font-semibold">{title}</h2>
      <div className="flex flex-col gap-3 p-4">{children}</div>
    </section>
  );
}

/** A calendar or icon tile beside two lines of text. */
export function FactTile({ tile, title, children }: { tile: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-12 flex-none place-items-center overflow-hidden rounded-cover border border-line-strong">{tile}</span>
      <p className="min-w-0 break-words"><span className="block font-semibold">{title}</span>{children && <span className="block text-muted">{children}</span>}</p>
    </div>
  );
}

export function StepIndicator({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-3" aria-label={`Step ${step} of ${total}`} role="img">
      <div className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cx("h-1.5 w-8 rounded-chip", i < step ? "bg-base-1" : "bg-line")} />
        ))}
      </div>
      <span className="text-meta font-semibold text-muted">{step}/{total}</span>
    </div>
  );
}

/** Pending-work queue section (ux.md Connections, ideation J06). */
export function QueueSection({
  title, count, hint, headingId, children,
}: { title: string; count?: number; hint?: ReactNode; headingId?: string; children: ReactNode }) {
  const ownId = useId();
  const id = headingId ?? ownId;
  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline gap-2">
        <h2 id={id} tabIndex={headingId ? -1 : undefined} className="text-lead">{title}</h2>
        {count !== undefined && <span className="text-meta text-muted">{count}</span>}
      </div>
      {hint && <p className="text-meta text-muted">{hint}</p>}
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}

// --- Tabs ---

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}
export function Tabs<T extends string>({
  tabs, value, onChange, label, look = "line",
}: { tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string; look?: "line" | "pill" }) {
  const pill = look === "pill";
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    onChange(target.id);
    e.currentTarget.querySelector<HTMLElement>(`[data-tab="${target.id}"]`)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey} className={pill ? "inline-flex rounded-chip bg-base-2 p-1" : "flex gap-1 overflow-x-auto border-b border-line"}>
      {tabs.map((t) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-tab={t.id}
            id={`tab-${t.id}`}
            aria-selected={selected}
            aria-controls={`panel-${t.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cx(
              "min-h-11 whitespace-nowrap text-body",
              pill ? "rounded-chip px-4" : "-mb-px border-b-[3px] px-3",
              pill && (selected ? "bg-base-1 font-semibold text-on-base-1" : "text-ink hover:bg-tint"),
              !pill && (selected ? "border-base-1 font-semibold text-ink" : "border-transparent text-muted hover:text-ink"),
            )}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span className="ml-1.5 rounded-chip bg-base-1 px-1.5 py-0.5 text-meta font-semibold text-on-base-1">{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} tabIndex={-1} className="pt-4">
      {children}
    </div>
  );
}

// --- Form fields ---

const INPUT =
  "block w-full min-h-11 rounded-control border border-line-strong bg-surface px-3 py-2 text-body text-ink placeholder:text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:border-2";

export function Field({
  label, help, error, optional, children,
}: {
  label: string; help?: ReactNode; error?: string; optional?: boolean;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const described = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      {help && <p id={`${id}-help`} className="text-meta text-muted">{help}</p>}
      <div className="mt-1.5">{children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}</div>
      {error && (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1.5 text-body font-semibold text-danger">
          <CircleAlert aria-hidden size={16} className="mt-1 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}
export const TextInput = (props: ComponentProps<"input">) => <input {...props} className={cx(INPUT, props.className)} />;
export const Textarea = (props: ComponentProps<"textarea">) => <textarea rows={4} {...props} className={cx(INPUT, props.className)} />;
export const Select = (props: ComponentProps<"select">) => <select {...props} className={cx(INPUT, props.className)} />;

/** A labelled on/off choice, as a real checkbox. */
export function Toggle({
  checked, onChange, label, help, disabled,
}: { checked: boolean; onChange: (next: boolean) => void; label: string; help?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={help ? `${id}-help` : undefined}
        className="mt-0.5 size-6 flex-none accent-base-1"
      />
      <div>
        <label htmlFor={id} className="font-semibold">{label}</label>
        {help && <p id={`${id}-help`} className="text-meta text-muted">{help}</p>}
      </div>
    </div>
  );
}

// --- TagPicker: options always come from GET /vocabulary ---

export function TagPicker<T extends string>({
  label, options, value, onChange, max, help, error, disabled,
}: {
  label: string; options: { value: string; label: string }[]; value: T[];
  onChange: (next: T[]) => void; max?: number; help?: ReactNode;
  /** Field-level message, styled as in Field. */
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const full = max !== undefined && value.length >= max;
  return (
    <fieldset aria-describedby={cx(`${id}-help`, error && `${id}-error`)} disabled={disabled}>
      <legend className="font-semibold">{label}</legend>
      <p id={`${id}-help`} className="text-meta text-muted">
        {help} {max !== undefined && `Choose up to ${max}. ${value.length} chosen.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const pressed = value.includes(o.value as T);
          return (
            <FilterChip
              key={o.value}
              pressed={pressed}
              onChange={(next) => {
                if (next && full) return;
                onChange(next ? [...value, o.value as T] : value.filter((v) => v !== o.value));
              }}
            >
              {o.label}
            </FilterChip>
          );
        })}
      </div>
      {full && <p role="status" className="mt-1.5 text-meta text-muted">That&apos;s the most you can choose. Remove one to add another.</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1.5 text-body font-semibold text-danger">
          <CircleAlert aria-hidden size={16} className="mt-1 flex-none" />
          {error}
        </p>
      )}
    </fieldset>
  );
}

// --- VisibilityToggle (UX-002) ---

/** The disclosure the PRD requires wherever "Private: matching" is offered (MD-022, AC-020). */
export const PRIVATE_MATCHING_HELP =
  "Private: matching is never shown on your card. It is used to find good matches, and can be seen by the admin and by the facilitators of circles you belong to or have applied to. Each time they look, it is logged.";

export function VisibilityToggle({
  fieldLabel, value, onChange, showHelp = false,
}: { fieldLabel: string; value: Visibility; onChange: (next: Visibility) => void; showHelp?: boolean }) {
  const name = useId();
  const option = (v: Visibility, text: string, Icon: typeof Eye) => (
    <label
      className={cx(
        "flex min-h-8 cursor-pointer items-center gap-1.5 rounded-chip border px-3 py-1 text-meta has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
        value === v ? "border-base-1 bg-base-1 font-semibold text-on-base-1" : "border-line-strong bg-surface text-ink",
      )}
    >
      <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
      <Icon aria-hidden size={14} />
      {text}
    </label>
  );
  return (
    <fieldset className="mt-2">
      <legend className="sr-only">Who can see {fieldLabel}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="text-meta text-muted">Who sees this:</span>
        {option("public", "Public", Eye)}
        {option("matching_only", "Private: matching", Lock)}
      </div>
      {showHelp && <p className="mt-1.5 text-meta text-muted">{PRIVATE_MATCHING_HELP}</p>}
    </fieldset>
  );
}

// --- Dialogs: native <dialog> gives a focus trap, Escape, and focus return ---

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return {
    ref,
    // The native event also follows our own close(). By then the caller may have opened the next
    // dialog (menu, then Block), which a second onClose would shut again.
    onClose: () => { if (open) onClose(); },
    onClick: (e: React.MouseEvent<HTMLDialogElement>) => {
      if (e.target === ref.current) onClose();
    },
  };
}

/** Bottom sheet on phones, centred panel on wider screens. */
export function Sheet({
  open, onClose, title, children, footer,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const dialog = useDialog(open, onClose);
  const id = useId();
  return (
    <dialog
      {...dialog}
      aria-labelledby={id}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none rounded-t-card bg-surface p-0 md:m-auto md:max-w-lg md:rounded-card"
    >
      {open && (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 id={id} className="text-lead">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-control hover:bg-tint">
              <X aria-hidden size={20} />
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Destructive actions only (ux.md §4). */
export function ConfirmDialog({
  open, onClose, onConfirm, title, children, confirmLabel, cancelLabel = "Keep as it is", busy, busyLabel,
}: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; children?: ReactNode;
  confirmLabel: string; cancelLabel?: string; busy?: boolean; busyLabel?: string;
}) {
  // While the action runs, the dialog stays: Escape and the backdrop wait for the answer too.
  const dialog = useDialog(open, () => { if (!busy) onClose(); });
  const id = useId();
  return (
    <dialog {...dialog} onCancel={(e) => { if (busy) e.preventDefault(); }} aria-labelledby={id} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-0">
      {open && (
        <div className="p-4">
          <h2 id={id} className="text-lead">{title}</h2>
          <div className="mt-2 space-y-2">{children}</div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {/* First in the dialog, so it takes the initial focus: the safe choice. */}
            <Button variant="quiet" onClick={onClose} disabled={busy}>{cancelLabel}</Button>
            <Button variant="danger" onClick={onConfirm} busy={busy}>{busy && busyLabel ? busyLabel : confirmLabel}</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function NotFoundPanel({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <EmptyState title="We couldn't find that page" action={<LinkButton href={backHref}>{backLabel}</LinkButton>}>
      It may have been removed, or the link may be wrong.
    </EmptyState>
  );
}
