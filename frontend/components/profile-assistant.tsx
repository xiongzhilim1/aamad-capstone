"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { isAbort, toApiError, type ApiError } from "@/lib/api/http";
import type { OwnProfile, S, Visibility } from "@/lib/api/types";
import { useToast, useVocab } from "@/lib/app-context";
import { overLimit, toProfileUpdate } from "@/lib/profile";
import { useAction } from "@/lib/use-query";
import {
  Banner, Button, Card, ErrorBanner, Field, PRIVATE_MATCHING_HELP, Select, TagPicker, Textarea, TextInput, VisibilityToggle,
} from "./ui";

type DraftFields = Required<Pick<S["ProfileDraft"], "interests" | "challenges" | "looking_for">> & {
  industry: S["Industry"] | null;
  summary: string;
};
type FieldName = "interests" | "challenges" | "looking_for" | "industry" | "summary";
const FIELDS: FieldName[] = ["looking_for", "interests", "challenges", "industry", "summary"];

const fromDraft = (d?: S["ProfileDraft"] | null): DraftFields => ({
  interests: d?.interests ?? [], challenges: d?.challenges ?? [], looking_for: d?.looking_for ?? [],
  industry: d?.industry ?? null, summary: d?.summary ?? "",
});

/**
 * AI profile assistant (US-024). The draft is a proposal: nothing is saved until the person
 * presses "Save these" (MN-013). If the assistant fails, the same editor opens for picking
 * tags by hand and the text stays in the box (MC-006).
 */
export function ProfileAssistant({
  profile, onSaved, manualFirst = false,
}: { profile: OwnProfile; onSaved: (next: OwnProfile) => void; manualFirst?: boolean }) {
  const { vocab, label } = useVocab();
  const toast = useToast();
  const save = useAction();
  const [text, setText] = useState("");
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null);
  const [textError, setTextError] = useState<string>();
  /** "draft": from the assistant, held by the server. "manual": picked by hand. */
  const [mode, setMode] = useState<null | "draft" | "manual">(manualFirst ? "manual" : null);
  const [fields, setFields] = useState<DraftFields>(() => (manualFirst ? fromDraft(profile) : fromDraft()));
  const [visibility, setVisibility] = useState<Record<string, Visibility>>(() => ({ ...profile.visibility }));
  const controller = useRef<AbortController | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const max = vocab.limits.free_text_max ?? 1500;
  const summaryMax = vocab.limits.summary_max ?? 200;

  // A reload keeps an unsaved draft: the server still holds it.
  useEffect(() => {
    let live = true;
    api.getProfileDraft().then(
      (held) => {
        if (!live || held.status !== "draft") return;
        setText(held.source_text ?? "");
        setFields(fromDraft(held.draft));
        setMode("draft");
      },
      () => {},
    );
    return () => {
      live = false;
      controller.current?.abort();
    };
  }, []);

  const openManual = (reason: { title: string; message: string } | null) => {
    setFailure(reason);
    setFields(fromDraft(profile));
    setMode("manual");
  };

  const summarise = async () => {
    const tooLong = overLimit(text, max);
    if (tooLong) return setTextError(tooLong);
    setTextError(undefined);
    setFailure(null);
    setRunning(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const response = await api.createProfileDraft(text, { signal: abort.signal });
      if (response.status === "draft") {
        setFields(fromDraft(response.draft));
        setMode("draft");
        requestAnimationFrame(() => editor.current?.focus());
      } else {
        const retry = response.fallback?.retry_at
          ? ` Try again at ${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(response.fallback.retry_at))}.`
          : "";
        openManual({
          title: "The assistant didn't work this time.",
          message: `${response.fallback?.message ?? "Nothing was lost."}${retry} Your text is still here, and you can pick tags by hand below.`,
        });
      }
    } catch (e) {
      if (isAbort(e)) return;
      const error: ApiError = toApiError(e);
      const field = error.fieldMessage("text");
      if (field) setTextError(field);
      else openManual({ title: "The assistant didn't work this time.", message: `${error.message} Your text is still here, and you can pick tags by hand below.` });
    } finally {
      setRunning(false);
    }
  };

  const chosenVisibility = () => Object.fromEntries(FIELDS.map((f) => [f, visibility[f] ?? "public"]));

  const saveThese = async () => {
    const body = { ...fields, summary: fields.summary.trim() || null, visibility: chosenVisibility() };
    const next = await save.run("save", () =>
      mode === "draft"
        ? api.acceptProfileDraft(body)
        : api.putMyProfile(toProfileUpdate(profile, { ...body, visibility: { ...profile.visibility, ...body.visibility } })),
    );
    if (!next) return;
    setMode(null);
    setText("");
    setFailure(null);
    toast("Saved to your profile.");
    onSaved(next);
  };

  const discard = async () => {
    if (mode === "draft") {
      const ok = await save.run("discard", async () => (await api.discardProfileDraft(), true));
      if (!ok) return;
      setText("");
      toast("Draft discarded. Nothing was saved.");
    }
    setMode(null);
    setFailure(null);
  };

  const summaryError = overLimit(fields.summary, summaryMax) ?? save.error?.fieldMessage("summary");
  const toggle = (field: FieldName) => (
    <VisibilityToggle
      fieldLabel={label(field)}
      value={visibility[field] ?? "public"}
      onChange={(v) => setVisibility((prev) => ({ ...prev, [field]: v }))}
    />
  );

  return (
    <div className="space-y-4">
      <Field
        label="Tell us about your business, in your own words"
        help={`A few sentences is enough. Only you see this text; it is deleted once you save or discard the draft. ${text.length.toLocaleString("en")} of ${max.toLocaleString("en")} characters.`}
        error={textError}
      >
        {(p) => (
          <Textarea
            {...p}
            rows={5}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (textError) setTextError(overLimit(e.target.value, max));
            }}
            placeholder="For example: I opened a small bakery last year. I'm learning to market it and would like to meet other owners."
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={summarise} disabled={!text.trim() || running}>
          <Sparkles aria-hidden size={18} />
          {running ? "Summarising…" : mode === "draft" ? "Summarise again" : "Summarise"}
        </Button>
        {running && <Button variant="quiet" onClick={() => controller.current?.abort()}>Cancel</Button>}
        {mode === null && !running && <Button variant="quiet" onClick={() => openManual(null)}>Pick tags by hand instead</Button>}
      </div>
      {running && <Banner tone="info" title="Summarising your text…">This usually takes a few seconds. Nothing is saved yet.</Banner>}
      {failure && <Banner tone="warning" title={failure.title}>{failure.message}</Banner>}

      {mode && (
        <Card className="space-y-5 border-line-strong" >
          <div ref={editor} tabIndex={-1}>
            <h3 className="text-lead">{mode === "draft" ? "Draft, not saved yet" : "Pick your tags by hand"}</h3>
            <p className="text-muted">
              {mode === "draft"
                ? "The assistant suggested these from your text. Change anything, then save or discard."
                : "Choose what fits. Nothing is saved until you press Save these."}
            </p>
          </div>
          <Banner tone="info" live={false} title="Who sees each field">{PRIVATE_MATCHING_HELP}</Banner>
          <div>
            <TagPicker label="What you're looking for" options={vocab.looking_for} value={fields.looking_for} max={vocab.limits.tags_max}
              onChange={(v) => setFields((f) => ({ ...f, looking_for: v }))} />
            {toggle("looking_for")}
          </div>
          <div>
            <TagPicker label="Interests" options={vocab.interests} value={fields.interests} max={vocab.limits.tags_max}
              onChange={(v) => setFields((f) => ({ ...f, interests: v }))} />
            {toggle("interests")}
          </div>
          <div>
            <TagPicker label="Challenges" options={vocab.challenges} value={fields.challenges} max={vocab.limits.tags_max}
              onChange={(v) => setFields((f) => ({ ...f, challenges: v }))} />
            {toggle("challenges")}
          </div>
          <div>
            <Field label="Industry" optional>
              {(p) => (
                <Select {...p} value={fields.industry ?? ""} onChange={(e) => setFields((f) => ({ ...f, industry: (e.target.value || null) as S["Industry"] | null }))}>
                  <option value="">Not set</option>
                  {vocab.industries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              )}
            </Field>
            {toggle("industry")}
          </div>
          <div>
            <Field label="One-line summary" optional help={`${fields.summary.length} of ${summaryMax} characters.`} error={summaryError}>
              {(p) => <TextInput {...p} value={fields.summary} onChange={(e) => setFields((f) => ({ ...f, summary: e.target.value }))} />}
            </Field>
            {toggle("summary")}
          </div>
          {save.error && !save.error.fieldMessage("summary") && <ErrorBanner error={save.error} what="save these" />}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={saveThese} busy={save.pending === "save"} disabled={!!overLimit(fields.summary, summaryMax)}>Save these</Button>
            <Button variant="quiet" onClick={discard} busy={save.pending === "discard"}>Discard</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
