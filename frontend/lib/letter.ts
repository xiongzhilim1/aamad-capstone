import type { CircleCard, PersonCard } from "./api/types";

/**
 * The letter's sentences (ux.md §12.3): fixed patterns over the fields the list card shows. No model
 * writes them and they add nothing. An empty or private field leaves its clause out; with nothing left
 * the sentence goes. Always "they". Faith context and circle labels stay labels, not sentences.
 */
type Label = (value: string | null | undefined) => string;

/** A label inside a sentence: "Cash flow" becomes "cash flow", "AI tools" stays. */
const mid = (text: string) => (/^\p{Lu}\p{Lu}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const join = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0] ?? "");
const article = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
/** What is looked for is one person or group: "a mentor". The rest are not counted: "peer support". */
const COUNTED = new Set(["accountability_partner", "mentor", "mentee", "cofounder", "learning_group"]);
const around = (area: string, label: Label) => `around ${/territories|islands/.test(area) ? "the " : ""}${label(area)}`;
const MEET: Record<string, string> = { in_person: "in person", online: "online", either: "online or in person" };

export function personSentences(p: PersonCard, label: Label): string[] {
  const stage = mid(label(p.stage));
  const who = [
    `${p.display_name} is ${p.stage === "aspiring" ? stage : article(stage)}`,
    p.industry && (p.industry === "other" ? " in another industry" : ` in ${mid(label(p.industry))}`),
    p.area && `, ${around(p.area, label)}`,
  ].filter(Boolean).join("");

  const tags = (values: string[] | undefined, one: string, many: string) =>
    values?.length ? `${join(values.map((v) => mid(label(v))))} as ${values.length > 1 ? many : one}` : "";
  const looking = join((p.looking_for ?? []).map((v) => (COUNTED.has(v) ? article(mid(label(v))) : mid(label(v)))));
  const listed = [tags(p.interests, "an interest", "interests"), tags(p.challenges, "a challenge", "challenges")].filter(Boolean);
  const more = [
    looking && `They're looking for ${looking}.`,
    listed.length > 0 && `They list ${listed.join(", and ")}.`,
    p.meeting_mode && `They prefer to meet ${MEET[p.meeting_mode] ?? mid(label(p.meeting_mode))}.`,
  ].filter(Boolean).join(" ");
  return [`${who}.`, more].filter(Boolean);
}

export function circleSentences(c: CircleCard, label: Label): string[] {
  const where = [c.meeting_mode && `meets ${MEET[c.meeting_mode] ?? mid(label(c.meeting_mode))}`, c.area && around(c.area, label)].filter(Boolean);
  const first = where.length ? `This circle ${c.meeting_mode ? "" : "is "}${where.join(", ")}.` : "";
  const more = [
    c.tags?.length ? `It's about ${join(c.tags.map((t) => mid(label(t))))}.` : "",
    c.admission_policy === "open" ? "It's open to join." : "The facilitator approves each request.",
    c.member_count != null ? `It has ${c.member_count} ${c.member_count === 1 ? "member" : "members"}.` : "",
  ].filter(Boolean).join(" ");
  return [first, first ? more : more.replace(/^It's/, "This circle is")].filter(Boolean);
}
