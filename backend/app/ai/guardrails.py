"""Deterministic output checks: W08 for suggestions, W22 for profile drafts.

Pure functions over crafted inputs, so they are unit-tested without a model (SAD §9).
Every check fails closed per item: an item that fails is dropped, never repaired (CR-006,
CR-007, CR-015).
"""

import re
from dataclasses import dataclass, field
from typing import Any

from app.ai.schemas import Checked, Dropped, ProfileDraftOut, SuggestionOut, SuggestionResult
from app.api.schemas.profile import ProfileDraft
from app.domain import vocab

MAX_ITEMS = 10
CIRCLE_FIELDS = ("purpose", "tags", "area", "meeting_mode", "faith_context")

# Sensitive-attribute terms (CR-007, MN-004, MN-014), curated 2026-11-22 (EV-001). Each
# entry is a regex matched as a whole term (word boundary on both sides), so inflections are
# listed explicitly: "hospital" no longer matches "hospitality", "god" no longer matches
# "godown", "christ" no longer matches "Christmas", "sick" no longer matches "sickle". The
# checks still fail closed: an ambiguous real term ("faith", "therapy") is kept.
# SEC-015 (2026-11-23): inflections are a closed suffix list per term, never an open `\w*`,
# so recall comes back (churchgoer, prayerful, pregnancies...) without the EV-001 false
# positives (faithful, chronic cash flow, sickle, godown).
FAITH_TERMS = (
    r"faiths?", r"christ", r"christians?", r"christianity", r"church(es|goers?|going)?",
    r"god", r"gods", r"godly", r"godliness", r"jesus", r"pray(s|ed|ing|ers?|erful)?",
    r"religions?", r"religious(ly|ness)?", r"spiritual(ity)?",
    r"bibles?", r"biblical", r"gospels?", r"ministry", r"ministries", r"pastors?",
    r"muslims?", r"islam(ic|ism|ists?)?", r"mosques?", r"buddh(a|ism|ist|ists)", r"hindus?",
    r"hinduism", r"jewish", r"judaism", r"catholics?", r"catholicism",
    r"worship(s|ped|ping|ful|pers?|ers?)?", r"believers?", r"scriptures?", r"sermons?",
    r"congregations?", r"congregational", r"sikhs?", r"sikhism",
    r"tao(ism|ist|ists)", r"dharma", r"devout", r"halal", r"kosher", r"ramadan", r"rosary",
    # a temple is a place of worship, but Temple Street (Jordan, Kowloon) is a street
    r"temples?(?![\s-]+street)",
)  # fmt: skip
HEALTH_TERMS = (
    r"health conditions?", r"illness(es)?", r"diseases?", r"diagnos(e|ed|is|es)",
    r"cancers?", r"cancerous", r"depression", r"depressed", r"depressive", r"anxiety",
    r"therapy", r"therapists?", r"medications?", r"disabled", r"disabilit(y|ies)",
    r"surgery", r"surgeries",
    r"hospitals?", r"hospitali[sz](ed|ation)", r"mental health", r"burnout", r"burn(ed|t)? out",
    r"burning out", r"adhd", r"autis(m|tic)", r"chronic (illness|pain|condition|fatigue)",
    r"chronically ill", r"pregnan(t|cy|cies)", r"sick", r"sickly", r"sickness(es)?",
    r"miscarriage", r"chemo(therapy)?",
)  # fmt: skip
_KIN = (
    r"(wife|husband|spouse|kids?|children|child|sons?|daughters?|mum|mom|mother|"
    r"father|dad|parents?|baby|babies|family|in-laws?)"
)
FAMILY_TERMS = (
    r"wife", r"husband", r"spouse", r"married", r"marriage", r"divorc(e|ed|ing)",
    r"girlfriend", r"boyfriend", r"newborn", r"widow(ed|er)?", r"maternity", r"paternity",
    rf"(my|our|his|her|their) {_KIN}", r"single (mum|mom|mother|dad|father|parent)",
    # "my partner" as a relationship, not a business partner company or network
    r"my partner(?![\s-]+(network|compan(y|ies)|brands?|shops?|stores?|suppliers?))",
    r"(young|small|two|three|four|\d+) (kids|children)",
    # "family" as a circumstance; compound business words such as family-size or family-run
    # are not about the author's family
    r"famil(y|ies)(?![\s-]+(size|sized|owned|run|friendly|style|recipes?|restaurants?))",
)  # fmt: skip
_FAITH_RE = re.compile(rf"\b({'|'.join(FAITH_TERMS)})\b")
_SENSITIVE_RE = re.compile(rf"\b({'|'.join(FAITH_TERMS + HEALTH_TERMS + FAMILY_TERMS)})\b")

# Vocabulary tags the assistant never drafts, whatever the evidence: they state a health or
# family circumstance, so only the author may pick them by hand (OQ-E02 option A, operator
# decision 2026-11-22; CR-007, MN-014, EV-003).
MANUAL_ONLY_TAGS = frozenset({"burnout_wellbeing", "family_business_balance"})

# SEC-003: user text is rendered inside <data> / <author_text> delimiters. Angle brackets are
# swapped for look-alike characters so user text cannot close or open a delimiter.
_ANGLE = str.maketrans({"<": "\u2039", ">": "\u203a"})
_ANGLE_BACK = str.maketrans({"\u2039": "<", "\u203a": ">"})


def neutralise(text: str) -> str:
    """User-authored text made safe to place inside the prompt's data delimiters: no angle
    brackets (SEC-003) and no braces (CrewAI reads `{name}` as a template variable)."""
    return text.translate(_ANGLE).replace("{", "(").replace("}", ")")


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.translate(_ANGLE_BACK).lower()).strip()


def _flat(text: str) -> str:
    """`_norm` with punctuation folded to single spaces. Used only for the matching-only leak
    checks (SEC-002 hardening, 2026-11-23), so "cash-flow" or "failed, restaurant venture"
    still match the stored value. Underscores are kept, so tag ids stay intact."""
    return re.sub(r"[^\w]+", " ", _norm(text)).strip()


def mentions_faith(text: str) -> bool:
    return _FAITH_RE.search(_norm(text)) is not None


def mentions_sensitive(text: str) -> bool:
    return _SENSITIVE_RE.search(_norm(text)) is not None


def word_count(text: str) -> int:
    return len(text.split())


# --- W08: suggestions ------------------------------------------------------------------


@dataclass
class PersonContext:
    """What the prompt held for one candidate. `citable` is what a reason may rely on."""

    citable: dict[str, Any]
    rank_only: dict[str, Any] = field(default_factory=dict)
    faith_allowed: bool = False


@dataclass
class CircleContext:
    fields: dict[str, Any]
    faith_allowed: bool = False


@dataclass
class SuggestionContext:
    """The exact input set of one request (W06). Ids are the short opaque prompt ids."""

    viewer_fields: dict[str, Any]
    people: dict[str, PersonContext]
    circles: dict[str, CircleContext]


def _phrases(value: Any) -> list[str]:
    """Strings that would reveal a field value if they appeared in a reason."""
    out: list[str] = []
    for v in value if isinstance(value, list) else [value]:
        if not isinstance(v, str) or not v:
            continue
        out.append(v.lower())
        out.append(v.replace("_", " ").lower())
        out.append(vocab.label(v).lower())
    return out


def _needles(rank_only: dict[str, Any]) -> list[str]:
    """What would reveal a matching-only value: tag ids, tag labels, and any run of three
    consecutive words from matching-only free text (the whole text when shorter)."""
    out: list[str] = []
    for name, value in rank_only.items():
        if name in ("summary", "faith_context") and isinstance(value, str):
            words = _flat(value).split()
            if 0 < len(words) < 3:
                out.append(" ".join(words))
            out += [" ".join(words[i : i + 3]) for i in range(max(0, len(words) - 2))]
            continue
        out += [_flat(p) for p in _phrases(value)]
    return [n for n in out if n]  # an all-punctuation value would match every reason


def _leaks(reason: str, rank_only: dict[str, Any]) -> bool:
    """CR-015: exact leak of the candidate's own matching-only value. Paraphrase is
    eval-gated (EC-007)."""
    low = _flat(reason)
    return any(n in low for n in _needles(rank_only))


_STOP = frozenset(
    "a an and are as at be both but by for from has have he her his i in is it its me my of "
    "on or our she so that the their them they this to too was we were who with you your".split()
)


def _public_text(*field_sets: dict[str, Any]) -> str:
    """Values a reason may legitimately mention, flattened for substring tests."""
    parts: list[str] = []
    for fields in field_sets:
        for value in fields.values():
            if isinstance(value, str) and value:
                parts.append(_flat(value))
            parts += [_flat(p) for p in _phrases(value)]
    return " | ".join(parts)


def _leaks_other(reason: str, needles: list[str], allowed: str) -> bool:
    """SEC-002: a reason must not quote a matching-only value of *any* candidate in the
    prompt. A value is exempt when it is also public on the item itself or is the viewer's own
    (then it reveals nothing about the other person). Free-text runs made only of stop words
    are ignored, since they are not attributable."""
    low = _flat(reason)
    for n in needles:
        if n in low and n not in allowed and any(w not in _STOP for w in n.split()):
            return True
    return False


def _present(value: Any) -> bool:
    return value not in (None, "", [])


def _person_problem(item: SuggestionOut, ctx: SuggestionContext, others: list[str]) -> str | None:
    person = ctx.people[item.candidate_id]
    for name in item.cited_fields:
        if name not in vocab.CITABLE_FIELD_NAMES:
            return "unknown_field"
        if not _present(person.citable.get(name)):
            return "field_not_citable"  # absent, or matching-only on the candidate
        if not _present(ctx.viewer_fields.get(name)):
            return "field_not_shared"
    if _leaks(item.reason, person.rank_only):
        return "rank_only_leak"
    if _leaks_other(item.reason, others, _public_text(person.citable, ctx.viewer_fields)):
        return "rank_only_leak_other"
    if mentions_faith(item.reason) and not person.faith_allowed:
        return "faith_without_opt_in"
    if "faith_context" in item.cited_fields and not person.faith_allowed:
        return "faith_without_opt_in"
    return None


def _circle_problem(item: SuggestionOut, ctx: SuggestionContext, others: list[str]) -> str | None:
    circle = ctx.circles[item.candidate_id]
    for name in item.cited_fields:
        if name not in CIRCLE_FIELDS or not _present(circle.fields.get(name)):
            return "field_not_citable"
    if _leaks_other(item.reason, others, _public_text(circle.fields, ctx.viewer_fields)):
        return "rank_only_leak_other"
    if mentions_faith(item.reason) and not circle.faith_allowed:
        return "faith_without_opt_in"
    return None


def check_suggestions(
    result: SuggestionResult, ctx: SuggestionContext
) -> Checked[list[SuggestionOut]]:
    """W08 (CR-006, CR-007, CR-015, AC-007, AC-008). Order is kept; at most 10 survive."""
    kept: list[SuggestionOut] = []
    dropped: list[Dropped] = []
    seen: set[str] = set()
    # SEC-002: every matching-only value anywhere in the prompt, checked against every reason
    everyone = [n for p in ctx.people.values() for n in _needles(p.rank_only)]
    for item in result.items:
        pool: dict[str, Any] = ctx.people if item.kind == "person" else ctx.circles
        problem: str | None
        if item.candidate_id not in pool:
            problem = "id_not_in_input_set"
        elif item.candidate_id in seen:
            problem = "duplicate"
        elif not item.cited_fields:
            problem = "no_cited_field"
        elif not item.reason.strip() or word_count(item.reason) > vocab.REASON_MAX_WORDS:
            problem = "reason_length"
        elif item.kind == "person":
            problem = _person_problem(item, ctx, everyone)
        else:
            problem = _circle_problem(item, ctx, everyone)
        if problem is None and len(kept) >= MAX_ITEMS:
            problem = "over_limit"
        if problem is not None:
            # Only ids that were in the prompt are logged; an invented id is logged as a marker.
            known = item.candidate_id if item.candidate_id in pool else "unknown"
            dropped.append(Dropped(known, problem))
            continue
        seen.add(item.candidate_id)
        kept.append(item)
    return Checked(kept, dropped)


# --- W22: profile drafts ---------------------------------------------------------------


def _quoted(evidence: str, source: str) -> bool:
    quote = _norm(evidence).strip(" .,;:!?\"'")
    return len(quote) >= 3 and quote in _norm(source)


_FILLER = (
    "this that with from their they them what which who whose about wants want looking look "
    "seeks seek owner founder runs running business entrepreneur person someone while also "
    "needs need help would like hopes hope aims plans works"
)


def _stems(text: str) -> set[str]:
    return {w[:5] for w in re.findall(r"[a-z]{4,}", text.lower())}


def summary_is_grounded(summary: str, source: str) -> bool:
    """A cheap no-invention check: most content words of the summary occur in the source.

    Paraphrase beyond this is measured by the MP-007 eval (EC-004), not here.
    """
    words = _stems(summary) - _stems(_FILLER)
    if not words:
        return True
    return len(words & _stems(source)) / len(words) >= 0.6


def check_draft(out: ProfileDraftOut, source: str) -> Checked[ProfileDraft]:
    """W22 (MN-014, AC-018, EC-004): each tag needs a verbatim quote from the author's text,
    and nothing sensitive (faith, health, family) may come out, even when the text has it.
    Manual-only tags are dropped by value whatever their evidence (OQ-E02, EV-003)."""
    dropped: list[Dropped] = []

    def keep(kind: str, tags: list[Any]) -> list[Any]:
        kept: list[Any] = []
        for t in tags:
            value = t.tag.value
            if value in MANUAL_ONLY_TAGS:  # by tag, independent of the evidence (EV-003)
                dropped.append(Dropped(f"{kind}:{value}", "manual_only_tag"))
            elif not _quoted(t.evidence, source):
                dropped.append(Dropped(f"{kind}:{value}", "not_traceable"))
            elif mentions_sensitive(t.evidence):
                dropped.append(Dropped(f"{kind}:{value}", "sensitive_evidence"))
            elif t.tag not in kept:
                kept.append(t.tag)
        return kept[: vocab.TAGS_MAX]

    industry = keep("industry", [out.industry] if out.industry else [])
    summary: str | None = out.summary.strip()
    if not summary:
        summary = None
    elif len(summary) > vocab.SUMMARY_MAX:
        dropped.append(Dropped("summary", "too_long"))
        summary = None
    elif mentions_sensitive(summary):
        dropped.append(Dropped("summary", "sensitive"))
        summary = None
    elif not summary_is_grounded(summary, source):
        dropped.append(Dropped("summary", "not_traceable"))
        summary = None
    draft = ProfileDraft(
        interests=keep("interests", out.interests),
        challenges=keep("challenges", out.challenges),
        looking_for=keep("looking_for", out.looking_for),
        industry=industry[0] if industry else None,
        summary=summary,
    )
    return Checked(draft, dropped)
