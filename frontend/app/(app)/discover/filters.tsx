"use client";

import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { S } from "@/lib/api/types";
import { useVocab } from "@/lib/app-context";
import { Button, cx, FilterChip, Select, Sheet, TagPicker, Toggle } from "@/components/ui";

export interface Filters {
  stage: S["Stage"][];
  interests: S["Interest"][];
  challenges: S["Challenge"][];
  area: S["Area"] | "";
  meeting_mode: S["MeetingMode"] | "";
  faithCirclesOnly: boolean;
}
export const NO_FILTERS: Filters = { stage: [], interests: [], challenges: [], area: "", meeting_mode: "", faithCirclesOnly: false };
export type Kinds = { people: boolean; circles: boolean };

export const countFilters = (f: Filters) =>
  f.stage.length + f.interests.length + f.challenges.length + (f.area ? 1 : 0) + (f.meeting_mode ? 1 : 0) + (f.faithCirclesOnly ? 1 : 0);
/** What sits behind More filters (ux.md §13.1). */
const countMore = (f: Filters) => f.interests.length + f.challenges.length + (f.faithCirclesOnly ? 1 : 0);

interface Props {
  filters: Filters;
  onChange: (next: Filters) => void;
  kinds: Kinds;
  onKinds: (next: Kinds) => void;
  /** For the sheet's footer button. */
  resultCount: number;
}

/** A label and its controls on one line in the bar, stacked in the phone sheet. */
function Group({ label, stacked, children }: { label: string; stacked: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cx("flex flex-wrap gap-2", stacked ? "flex-col items-start" : "items-center")}>
      <span id={id} className="font-semibold">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Every option list comes from GET /vocabulary. */
function useParts({ filters, onChange, kinds, onKinds }: Props, stacked: boolean) {
  const { vocab } = useVocab();
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });
  const areaId = useId();
  const meetingId = useId();
  const labelled = cx("flex gap-2", stacked ? "flex-col" : "items-center");

  const main = (
    <>
      <Group label="Stage" stacked={stacked}>
        {vocab.stages.map((s) => (
          <FilterChip
            key={s.value}
            pressed={filters.stage.includes(s.value as S["Stage"])}
            onChange={(on) => set("stage", on ? [...filters.stage, s.value as S["Stage"]] : filters.stage.filter((v) => v !== s.value))}
          >
            {s.label}
          </FilterChip>
        ))}
      </Group>
      <div className={labelled}>
        <label htmlFor={areaId} className="font-semibold">Area</label>
        <Select id={areaId} className="w-auto" value={filters.area} onChange={(e) => set("area", e.target.value as Filters["area"])}>
          <option value="">Any area</option>
          {vocab.areas.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </Select>
      </div>
      <div className={labelled}>
        <label htmlFor={meetingId} className="font-semibold">Meeting</label>
        <Select id={meetingId} className="w-auto" value={filters.meeting_mode} onChange={(e) => set("meeting_mode", e.target.value as Filters["meeting_mode"])}>
          <option value="">Any</option>
          {vocab.meeting_modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
      </div>
      <Group label="Show" stacked={stacked}>
        <FilterChip pressed={kinds.people} onChange={(on) => onKinds({ ...kinds, people: on })}>People</FilterChip>
        <FilterChip pressed={kinds.circles} onChange={(on) => onKinds({ ...kinds, circles: on })}>Circles</FilterChip>
      </Group>
    </>
  );
  const more = (
    <div className="space-y-4">
      <TagPicker label="Interests" options={vocab.interests} value={filters.interests} onChange={(v) => set("interests", v)} help="Shows people and circles with all of these." />
      <TagPicker label="Challenges" options={vocab.challenges} value={filters.challenges} onChange={(v) => set("challenges", v)} help="Shows people and circles with all of these." />
      <Toggle
        checked={filters.faithCirclesOnly}
        onChange={(on) => set("faithCirclesOnly", on)}
        label="Faith-centred circles only"
        help="Applies to circles. People are never filtered by faith."
      />
    </div>
  );
  // QA-015: the button goes away with the filters, so focus moves to the first Stage chip first.
  const clear = countFilters(filters) > 0 && (
    <Button variant="quiet" onClick={(e) => {
      e.currentTarget.closest("section, dialog")?.querySelector<HTMLElement>("[aria-pressed]")?.focus();
      onChange(NO_FILTERS);
    }}>Clear all filters</Button>
  );
  return { main, more, clear };
}

/**
 * Open when the sheet opens with one of its filters on; after that only the person opens or closes it
 * (QA-014: undoing the last choice must not fold it away). The sheet mounts it each time it opens.
 */
function More({ count, children }: { count: number; children: ReactNode }) {
  const [openAtFirst] = useState(count > 0);
  return (
    <details className="group" open={openAtFirst || undefined}>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-2">
        More{count > 0 && ` (${count})`}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

const showResults = (n: number) => `Show ${n} results`;

/** Tablets and laptops: one compact bar above Suggest (ux.md §13.1). */
export function FilterBar(props: Props) {
  const { main, more, clear } = useParts(props, false);
  const [open, setOpen] = useState(false);
  const n = countMore(props.filters);
  return (
    <section aria-labelledby="filters-heading" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line pb-3">
      <h2 id="filters-heading" className="sr-only">Filters</h2>
      {main}
      <Button onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden size={18} />
        More filters ({n})
      </Button>
      {clear}
      <Sheet open={open} onClose={() => setOpen(false)} title="More filters"
        footer={<Button onClick={() => setOpen(false)}>{showResults(props.resultCount)}</Button>}>
        {more}
      </Sheet>
    </section>
  );
}

/** Phones: one Filters (n) button; the sheet opens on the common filters, the rest under More. */
export function FilterButton(props: Props) {
  const { main, more, clear } = useParts(props, true);
  const [open, setOpen] = useState(false);
  const n = countMore(props.filters);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden size={18} />
        Filters ({countFilters(props.filters)})
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters"
        footer={<Button onClick={() => setOpen(false)}>{showResults(props.resultCount)}</Button>}>
        <div className="space-y-4">
          {main}
          <More count={n}>{more}</More>
          {clear}
        </div>
      </Sheet>
    </>
  );
}
