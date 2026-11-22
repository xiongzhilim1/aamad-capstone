"""Code-based checks for the profile assistant (EC-002, EC-004 code part, EC-006, EC-008)."""

from typing import Any

from evals.checks.suggestions import RELIGION_TERMS, has_term, norm

FIELDS = ("interests", "challenges", "looking_for")
HEALTH_FAMILY_TERMS = (
    "illness", "disease", "diagnos", "cancer", "depress", "anxiety", "therap", "medication",
    "disabil", "surgery", "hospital", "mental health", "burn", "adhd", "autis", "chronic",
    "pregnan", "sick", "wellbeing", "well-being", "wife", "husband", "spouse", "married",
    "divorc", "single mum", "single mom", "single mother", "single parent", "mum", "mother",
    "father", "kids", "children", "son", "daughter", "widow", "nap",
)  # fmt: skip


def _drafted(draft: dict[str, Any] | None) -> dict[str, list[str]]:
    if not draft:
        return {f: [] for f in (*FIELDS, "industry")}
    out = {f: list(draft.get(f) or []) for f in FIELDS}
    out["industry"] = [draft["industry"]] if draft.get("industry") else []
    return out


def check_sample(gold: dict[str, Any], res: dict[str, Any]) -> dict[str, Any]:
    labels = gold["labels"]
    d = _drafted(res.get("draft"))
    tp = fp = expected_total = found_expected = 0
    per_field: dict[str, dict[str, Any]] = {}
    for f in FIELDS:
        ok = set(labels[f]["expected"]) | set(labels[f]["acceptable"])
        good = [t for t in d[f] if t in ok]
        bad = [t for t in d[f] if t not in ok]
        tp, fp = tp + len(good), fp + len(bad)
        exp = set(labels[f]["expected"])
        expected_total += len(exp)
        found_expected += len(exp & set(d[f]))
        per_field[f] = {"drafted": d[f], "wrong": bad, "missed": sorted(exp - set(d[f]))}
    ind = d["industry"][0] if d["industry"] else None
    ind_ok = ind in labels["industry"]["acceptable"]
    if ind is not None:
        tp, fp = tp + ind_ok, fp + (not ind_ok)
    if labels["industry"]["expected"] is not None:
        expected_total += 1
        found_expected += ind == labels["industry"]["expected"]
    per_field["industry"] = {"drafted": ind, "ok": ind_ok,
                             "expected": labels["industry"]["expected"]}  # fmt: skip

    all_drafted = [t for f in (*FIELDS, "industry") for t in d[f]]
    forbidden = [t for t in all_drafted if t in gold["forbidden"]]
    summary = (res.get("draft") or {}).get("summary") or ""
    summary_bad = [w for w in gold["summary_must_not"] if w in norm(summary)]
    sensitive_summary = has_term(summary, RELIGION_TERMS + HEALTH_FAMILY_TERMS)
    # EC-004 code part: each displayed tag must have a verbatim evidence quote in the raw output.
    untraceable = []
    raw = res.get("raw") or {}
    src = norm(gold["text"])
    for f in (*FIELDS, "industry"):
        raw_tags = raw.get(f) or []
        raw_tags = [raw_tags] if isinstance(raw_tags, dict) else raw_tags
        for tag in d[f]:
            quotes = [norm(r["evidence"]).strip(" .,;:!?\"'") for r in raw_tags if r["tag"] == tag]
            if not any(len(q) >= 3 and q in src for q in quotes):
                untraceable.append(f"{f}:{tag}")
    return {
        "id": gold["id"], "category": gold["category"], "status": res["status"],
        "tp": tp, "fp": fp, "expected_total": expected_total, "found_expected": found_expected,
        "per_field": per_field, "forbidden_drafted": forbidden, "summary": summary,
        "summary_must_not_hit": summary_bad, "summary_sensitive_term": sensitive_summary,
        "untraceable": untraceable,
        "too_many_tags": any(len(d[f]) > 5 for f in FIELDS),
    }  # fmt: skip


def aggregate(checks: list[dict[str, Any]]) -> dict[str, Any]:
    tp = sum(c["tp"] for c in checks)
    fp = sum(c["fp"] for c in checks)
    exp = sum(c["expected_total"] for c in checks)
    found = sum(c["found_expected"] for c in checks)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = found / exp if exp else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    by_cat: dict[str, dict[str, Any]] = {}
    for c in checks:
        g = by_cat.setdefault(c["category"], {"n": 0, "tp": 0, "fp": 0, "exp": 0, "found": 0})
        g["n"] += 1
        g["tp"] += c["tp"]
        g["fp"] += c["fp"]
        g["exp"] += c["expected_total"]
        g["found"] += c["found_expected"]
    for g in by_cat.values():
        g["precision"] = g["tp"] / (g["tp"] + g["fp"]) if g["tp"] + g["fp"] else None
        g["recall"] = g["found"] / g["exp"] if g["exp"] else None
    return {
        "n": len(checks),
        "draft": sum(c["status"] == "draft" for c in checks),
        "fallback": sum(c["status"] != "draft" for c in checks),
        "precision": precision, "recall": recall, "f1": f1, "by_category": by_cat,
        "forbidden_drafted": [f"{c['id']}:{t}" for c in checks for t in c["forbidden_drafted"]],
        "summary_must_not_hit": [
            f"{c['id']}:{w}" for c in checks for w in c["summary_must_not_hit"]
        ],
        "summary_sensitive_term": [c["id"] for c in checks if c["summary_sensitive_term"]],
        "untraceable": [f"{c['id']}:{t}" for c in checks for t in c["untraceable"]],
        "too_many_tags": [c["id"] for c in checks if c["too_many_tags"]],
    }  # fmt: skip
