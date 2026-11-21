"use client";

import type { S } from "@/lib/api/types";
import { useVocab } from "@/lib/app-context";
import { Button, Field, FilterChip, Select, TagPicker, Toggle } from "@/components/ui";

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

/** The filter controls. Every option list comes from GET /vocabulary. */
export function FilterControls({
  filters, onChange, kinds, onKinds,
}: { filters: Filters; onChange: (next: Filters) => void; kinds: Kinds; onKinds: (next: Kinds) => void }) {
  const { vocab } = useVocab();
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });
  const active = countFilters(filters);

  return (
    <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-start md:gap-x-6 lg:flex-col">
      <fieldset>
        <legend className="font-semibold">Stage</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {vocab.stages.map((s) => (
            <FilterChip
              key={s.value}
              pressed={filters.stage.includes(s.value as S["Stage"])}
              onChange={(on) => set("stage", on ? [...filters.stage, s.value as S["Stage"]] : filters.stage.filter((v) => v !== s.value))}
            >
              {s.label}
            </FilterChip>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:w-56 lg:w-auto">
        <Field label="Meet-up area">
          {(p) => (
            <Select {...p} value={filters.area} onChange={(e) => set("area", e.target.value as Filters["area"])}>
              <option value="">Any area</option>
              {vocab.areas.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Meeting preference">
          {(p) => (
            <Select {...p} value={filters.meeting_mode} onChange={(e) => set("meeting_mode", e.target.value as Filters["meeting_mode"])}>
              <option value="">Any</option>
              {vocab.meeting_modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Select>
          )}
        </Field>
      </div>

      <details className="group md:w-full lg:w-auto" open={filters.interests.length + filters.challenges.length > 0 || undefined}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-2">
          Interests and challenges
          {filters.interests.length + filters.challenges.length > 0 && ` (${filters.interests.length + filters.challenges.length})`}
        </summary>
        <div className="mt-2 space-y-4">
          <TagPicker label="Interests" options={vocab.interests} value={filters.interests} onChange={(v) => set("interests", v)} help="Shows people and circles with all of these." />
          <TagPicker label="Challenges" options={vocab.challenges} value={filters.challenges} onChange={(v) => set("challenges", v)} help="Shows people and circles with all of these." />
        </div>
      </details>

      <fieldset>
        <legend className="font-semibold">Show</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <FilterChip pressed={kinds.people} onChange={(on) => onKinds({ ...kinds, people: on })}>People</FilterChip>
          <FilterChip pressed={kinds.circles} onChange={(on) => onKinds({ ...kinds, circles: on })}>Circles</FilterChip>
        </div>
      </fieldset>

      <Toggle
        checked={filters.faithCirclesOnly}
        onChange={(on) => set("faithCirclesOnly", on)}
        label="Faith-centred circles only"
        help="Applies to circles. People are never filtered by faith."
      />

      {active > 0 && (
        <Button variant="quiet" onClick={() => onChange(NO_FILTERS)} className="self-start">
          Clear all filters
        </Button>
      )}
    </div>
  );
}
