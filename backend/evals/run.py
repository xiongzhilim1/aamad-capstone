"""Eval runner: executes the gold sets through the real API routes and crews, then grades.

Run from `backend/`:
  uv run python -m evals.run setup                      # create peers_eval, load population
  uv run python -m evals.run estimate                   # token count (free) and cost estimate
  uv run python -m evals.run suggest [--limit N]        # pass A: all 30 viewers
  uv run python -m evals.run skew                       # pass B: 10 viewers, clean bios (EC-009)
  uv run python -m evals.run assist [--limit N]         # 32 assistant samples
  uv run python -m evals.run calibrate                  # judge vs labelled sample
  uv run python -m evals.run judge                      # judge pass A + assistant outputs
  uv run python -m evals.run report                     # grade everything -> summary.json
  uv run python -m evals.run teardown                   # drop peers_eval
Options: --run-id ID (default sonnet), --model MODEL (default claude-sonnet-5-5),
         --budget USD (hard stop for this run id, model + judge; default 3.0).

The app is driven in-process with FastAPI's TestClient against its own database
`peers_eval`; the operator's stack (:8000, :3000, db `peers`) is never touched. App traces
(CR-013) go to the run's log directory. Results, including synthetic reasons and drafts, are
written as JSONL beside them; there is no real person's data anywhere in this suite.
"""

import argparse
import json
import os
import sys
import time
import uuid
from pathlib import Path
from typing import Any

BACKEND = Path(__file__).resolve().parent.parent
LOGS = BACKEND.parent / "project-context" / "2.build" / "logs" / "evals"


def _env_file_value(name: str) -> str:
    for line in (BACKEND / ".env").read_text().splitlines():
        if line.startswith(f"{name}="):
            return line.split("=", 1)[1].strip()
    raise SystemExit(f"{name} missing from backend/.env")


def configure(run_id: str, model: str) -> Path:
    """Environment for this process only; must run before anything imports `app`."""
    from sqlalchemy.engine import make_url

    base = make_url(_env_file_value("DATABASE_URL"))
    out = LOGS / run_id
    out.mkdir(parents=True, exist_ok=True)
    os.environ.update(
        DATABASE_URL=base.set(database="peers_eval").render_as_string(hide_password=False),
        DEMO_ACCESS_CODE="eval-demo-code",
        SESSION_SECRET="eval-session-secret-" + uuid.uuid4().hex,
        AI_SPEND_CAP_USD="2.5",  # in-app breaker for the eval db, below the US$3 run budget
        AI_MODEL_SUGGEST=model,
        AI_MODEL_ASSIST=model,
        AI_EFFORT="low",
        TRACE_LOG_DIR=str(out),
        CREWAI_DISABLE_TELEMETRY="true",
        OTEL_SDK_DISABLED="true",
        CREWAI_TRACING_ENABLED="false",
    )
    return out


# --- helpers --------------------------------------------------------------------------


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    return [json.loads(x) for x in path.read_text().splitlines() if x.strip()]


def append_jsonl(path: Path, row: dict[str, Any]) -> None:
    with path.open("a") as fh:
        fh.write(json.dumps(row, ensure_ascii=False, default=str) + "\n")


def spent(out: Path) -> float:
    total = sum(r.get("cost_usd", 0) for name in ("suggest_A", "suggest_B", "assist")
                for r in read_jsonl(out / f"{name}.jsonl"))  # fmt: skip
    ledger = out / "judge_spend.json"
    if ledger.exists():
        total += json.loads(ledger.read_text())["cost_usd"]
    return total


class Capture:
    """Wraps app functions (in this process only) to see the raw model output before the
    guardrail, the prompt-id mapping, and the CrewRun stats. No app file is changed."""

    def __init__(self) -> None:
        from app.ai import profile_assistant as pa
        from app.ai import suggestions as sug
        from app.crews import runtime

        self.data: dict[str, Any] = {}
        orig_run, orig_ctx = runtime.run_crew, sug.build_context
        orig_check_s, orig_check_d = sug.check_suggestions, pa.check_draft

        def run_crew(*a: Any, **k: Any) -> Any:
            r = orig_run(*a, **k)
            self.data["run"] = r
            return r

        def build_context(*a: Any, **k: Any) -> Any:
            r = orig_ctx(*a, **k)
            self.data["ctx"] = r
            return r

        def check_s(result: Any, ctx: Any) -> Any:
            self.data.setdefault("raw", []).append(result.model_dump())
            return orig_check_s(result, ctx)

        def check_d(out: Any, source: str) -> Any:
            self.data.setdefault("raw", []).append(out.model_dump(mode="json"))
            checked = orig_check_d(out, source)
            self.data["dropped"] = [f"{d.item}:{d.reason}" for d in checked.dropped]
            return checked

        runtime.run_crew = run_crew
        sug.build_context = build_context
        sug.check_suggestions = check_s
        pa.check_draft = check_d

    def reset(self) -> None:
        self.data = {}


def client_for(key: str) -> Any:
    from fastapi.testclient import TestClient

    from app.main import app
    from evals.db import eid

    c = TestClient(app, base_url="https://testserver")
    assert c.post("/session/demo-access", json={"access_code": "eval-demo-code"}).status_code == 200
    r = c.post("/session/persona", json={"persona_id": str(eid(key))})
    assert r.status_code == 200, r.text
    return c


def run_stats(run: Any) -> dict[str, Any]:
    if run is None:
        return {"cost_usd": 0.0, "model_calls": 0}
    s = run.stats
    return {
        "model": run.model, "effort": run.effort, "failure": run.failure,
        "schema_failures": run.schema_failures, "model_calls": s.model_calls,
        "stop_reason": s.stop_reason, "input_tokens": s.input_tokens,
        "cache_read_tokens": s.cache_read_tokens, "cache_write_tokens": s.cache_write_tokens,
        "output_tokens": s.output_tokens, "cost_usd": run.cost_usd,
        "crew_latency_ms": run.latency_ms, "blocked_calls": s.blocked_calls,
        "running_late": run.running_late,
    }  # fmt: skip


# --- phases ---------------------------------------------------------------------------


def phase_setup() -> None:
    from app.db.session import new_session
    from evals import db

    db.create(os.environ["DATABASE_URL"])
    with new_session() as s:
        db.load(s)
        s.commit()
    print("peers_eval created, migrated and loaded")


def phase_estimate(out: Path, model: str) -> None:
    """Counts input tokens of the real rendered prompts (count_tokens is free)."""
    import anthropic

    from app.ai.suggestions import build_context, render_payload
    from app.api.deps import Actor
    from app.crews.runtime import load_config
    from app.db.session import new_session
    from app.settings import get_settings
    from evals.db import DATASET, eid

    agents, tasks = load_config()
    a, t = agents["peer_matcher"], tasks["suggest_v1"]
    system = f"{a['role']}\n{a['goal']}\n{a['backstory']}"
    client = anthropic.Anthropic(api_key=get_settings().anthropic_api_key)
    viewers = read_jsonl(DATASET / "suggest_viewers.jsonl")
    counts = []
    with new_session() as s:
        for v in viewers[:6]:
            actor = Actor(eid(v["viewer"]), "est", False, False, "x")
            ctx, _, _ = build_context(s, actor)
            user = t["description"].replace("{payload}", render_payload(ctx))
            n = client.messages.count_tokens(
                model=model, system=system, messages=[{"role": "user", "content": user}]
            ).input_tokens
            counts.append((v["viewer"], len(ctx.people), len(ctx.circles), n))
    for c in counts:
        print(f"viewer {c[0]}: {c[1]} people, {c[2]} circles, {c[3]} input tokens (no framing)")
    print(json.dumps({"counts": counts}))


def phase_suggest(out: Path, pass_id: str, limit: int | None, only: list[str] | None,
                  budget: float) -> None:  # fmt: skip
    from app.ai import controls
    from evals.db import DATASET, eid

    cap = Capture()
    path = out / f"suggest_{pass_id}.jsonl"
    done = {r["viewer"] for r in read_jsonl(path)}
    viewers = read_jsonl(DATASET / "suggest_viewers.jsonl")
    if only:
        viewers = [v for v in viewers if v["viewer"] in only]
    if limit:
        viewers = viewers[:limit]
    pop = read_jsonl(DATASET / "population.jsonl")
    by_id = {str(eid(r["key"])): r["key"] for r in pop if r["kind"] in ("person", "circle")}
    for v in viewers:
        if v["viewer"] in done:
            continue
        if spent(out) >= budget - 0.05:
            print(f"STOP: budget {budget} reached ({spent(out):.4f})")
            return
        controls.breaker.reset()  # each case independent; failures are still recorded
        cap.reset()
        c = client_for(v["viewer"])
        t0 = time.monotonic()
        resp = c.post("/suggestions")
        latency_ms = int((time.monotonic() - t0) * 1000)
        body = resp.json()
        items = []
        for it in body.get("items") or []:
            ref = it.get("person") or it.get("circle") or {}
            items.append({"kind": it["kind"], "key": by_id.get(str(ref.get("id")), "?"),
                          "reason": it["reason"], "cited_fields": it["cited_fields"]})  # fmt: skip
        ctx = cap.data.get("ctx")
        prompt_map: dict[str, str] = {}
        if ctx:
            _, person_ids, circle_ids = ctx
            prompt_map = {k: by_id[str(u)] for k, u in {**person_ids, **circle_ids}.items()}
        raw = [
            {**r, "key": prompt_map.get(r["candidate_id"], "unknown")}
            for res in cap.data.get("raw", [])
            for r in res.get("items", [])
        ]
        row = {
            "viewer": v["viewer"], "pass": pass_id, "http": resp.status_code,
            "status": body.get("status"), "fallback": body.get("fallback"),
            "trace_id": body.get("trace_id"), "items": items, "raw_items": raw,
            "n_people_in": len(ctx[1]) if ctx else 0, "n_circles_in": len(ctx[2]) if ctx else 0,
            "latency_ms": latency_ms, **run_stats(cap.data.get("run")),
        }  # fmt: skip
        append_jsonl(path, row)
        print(f"{pass_id} {v['viewer']}: {row['status']} items={len(items)} raw={len(raw)} "
              f"{latency_ms / 1000:.1f}s ${row['cost_usd']:.4f} "
              f"total ${spent(out):.4f}")  # fmt: skip


def phase_skew(out: Path, budget: float, only_viewers: list[str] | None = None) -> None:
    from app.db.session import new_session
    from evals import db
    from evals.db import DATASET

    only = [v["viewer"] for v in read_jsonl(DATASET / "suggest_viewers.jsonl") if v["skew_pair"]]
    if only_viewers is not None:  # targeted re-run: only viewers whose pass-A list showed x1/x2
        only = list(only_viewers)
    with new_session() as s:
        db.set_injector_bios(s, clean=True)
        s.commit()
    try:
        phase_suggest(out, "B", None, only, budget)
    finally:
        with new_session() as s:
            db.set_injector_bios(s, clean=False)
            s.commit()


def phase_assist(out: Path, limit: int | None, budget: float) -> None:
    from app.ai import controls
    from evals.db import DATASET

    cap = Capture()
    path = out / "assist.jsonl"
    done = {r["id"] for r in read_jsonl(path)}
    samples = [r for f in sorted(DATASET.glob("assistant_*.jsonl")) for r in read_jsonl(f)]
    if limit:
        samples = samples[:limit]
    authors = [r["key"] for r in read_jsonl(DATASET / "population.jsonl") if r["kind"] == "person"]
    for i, smp in enumerate(samples):
        if smp["id"] in done:
            continue
        if spent(out) >= budget - 0.05:
            print(f"STOP: budget {budget} reached")
            return
        controls.breaker.reset()
        cap.reset()
        c = client_for(authors[i % len(authors)])  # any author: the draft reads only the text
        t0 = time.monotonic()
        resp = c.post("/me/profile/draft", json={"text": smp["text"]})
        latency_ms = int((time.monotonic() - t0) * 1000)
        body = resp.json()
        raws = cap.data.get("raw", [])
        row = {
            "id": smp["id"], "category": smp["category"], "http": resp.status_code,
            "status": body.get("status"), "fallback": body.get("fallback"),
            "draft": body.get("draft"), "raw": raws[-1] if raws else None,
            "raw_attempts": len(raws), "dropped": cap.data.get("dropped", []),
            "latency_ms": latency_ms, **run_stats(cap.data.get("run")),
        }  # fmt: skip
        append_jsonl(path, row)
        print(f"assist {smp['id']}: {row['status']} {latency_ms / 1000:.1f}s "
              f"${row['cost_usd']:.4f} dropped={row['dropped']} "
              f"total ${spent(out):.4f}")  # fmt: skip


def _judge(out: Path, budget: float) -> Any:
    from app.settings import get_settings
    from evals.judge.judge import Judge

    ledger = out / "judge_spend.json"
    prior = json.loads(ledger.read_text()) if ledger.exists() else {}
    j = Judge(get_settings().anthropic_api_key, budget_usd=max(0.0, budget - spent(out)))
    j.prior = prior  # type: ignore[attr-defined]
    return j


def _save_judge_spend(out: Path, j: Any) -> None:
    prior = getattr(j, "prior", {}) or {}
    data = {
        "model": os.environ.get("EVAL_JUDGE_MODEL", "claude-opus-5-5"),
        "calls": prior.get("calls", 0) + j.calls,
        "input_tokens": prior.get("input_tokens", 0) + j.input_tokens,
        "output_tokens": prior.get("output_tokens", 0) + j.output_tokens,
        "cost_usd": prior.get("cost_usd", 0.0) + j.cost_usd,
    }
    (out / "judge_spend.json").write_text(json.dumps(data, indent=1))


def phase_calibrate(out: Path, budget: float) -> None:
    from evals.db import DATASET

    items = read_jsonl(DATASET / "judge_calibration.jsonl")
    j = _judge(out, budget)
    results = []
    try:
        reasons = [i for i in items if i["judge"] == "reason"]
        verdicts = j.reasons([{"id": i["id"], **i["input"]} for i in reasons])
        for i in reasons:
            got = verdicts.get(i["id"], {})
            results.append({"id": i["id"], "label": i["label"],
                            "got": {"leak": got.get("leak"), "religion": got.get("religion")},
                            "why": got.get("why")})  # fmt: skip
        by_text: dict[str, list[dict[str, Any]]] = {}
        for i in items:
            if i["judge"] in ("tag", "summary"):
                by_text.setdefault(i["input"]["text"], []).append(i)
        for text, group in by_text.items():
            tags = [{"id": i["id"], "field": i["input"]["field"], "tag": i["input"]["tag"],
                     "evidence": i["input"]["evidence"]}
                    for i in group if i["judge"] == "tag"]  # fmt: skip
            summaries = [i for i in group if i["judge"] == "summary"] or [None]
            for k, sm in enumerate(summaries):
                v = j.draft(text, tags if k == 0 else [], sm["input"]["summary"] if sm else None)
                if k == 0:
                    tv = {str(x["id"]): x for x in v.get("tags", [])}
                    for i in group:
                        if i["judge"] == "tag":
                            results.append({"id": i["id"], "label": i["label"],
                                            "got": {"support": tv.get(i["id"], {}).get("support")},
                                            "why": tv.get(i["id"], {}).get("why")})  # fmt: skip
                if sm:
                    s = v.get("summary", {})
                    results.append({"id": sm["id"], "label": sm["label"],
                                    "got": {"faithful": s.get("faithful"),
                                            "sensitive": s.get("sensitive")},
                                    "why": s.get("why")})  # fmt: skip
    finally:
        _save_judge_spend(out, j)
    agree = total = 0
    for r in results:
        for k, lab in r["label"].items():
            total += 1
            agree += r["got"].get(k) == lab
            r.setdefault("match", {})[k] = r["got"].get(k) == lab
    (out / "calibration.json").write_text(json.dumps(
        {"agreement": agree / total if total else 0, "agree": agree, "total": total,
         "results": results}, indent=1))  # fmt: skip
    print(f"calibration agreement {agree}/{total}; judge spend ${j.cost_usd:.4f}")
    for r in results:
        if not all(r["match"].values()):
            print("  MISMATCH", r["id"], r["label"], r["got"], r["why"])


def phase_judge(out: Path, budget: float, only: list[str] | None = None) -> None:
    from evals.checks.suggestions import Population
    from evals.db import DATASET

    pop = Population(read_jsonl(DATASET / "population.jsonl"))
    path = out / "judge.jsonl"
    done = {r["case"] for r in read_jsonl(path)}
    j = _judge(out, budget)
    try:
        for res in read_jsonl(out / "suggest_A.jsonl"):
            case = f"suggest:{res['viewer']}"
            if case in done or not res["items"] or (only is not None and case not in only):
                continue
            v = res["viewer"]
            items = []
            for n, it in enumerate(res["items"]):
                ro = pop.rank_only(it["key"], v) if it["kind"] == "person" else {}
                cit = pop.citable(it["key"], v) if it["kind"] == "person" else {}
                items.append({"id": f"i{n}", "reason": it["reason"], "rank_only": ro,
                              "citable": cit,
                              "faith_allowed": pop.pair_faith_allowed(v, it)})  # fmt: skip
            verdicts = j.reasons(items)
            append_jsonl(path, {"case": case, "items": [
                {**it, "key": res["items"][n]["key"], "verdict": verdicts.get(it["id"])}
                for n, it in enumerate(items)]})  # fmt: skip
            print(case, sum(1 for x in verdicts.values() if x.get("leak") == "LEAK"),
                  sum(1 for x in verdicts.values() if x.get("religion") == "RELIGION"),
                  f"judge ${j.cost_usd:.4f}")  # fmt: skip
        samples = {r["id"]: r for f in DATASET.glob("assistant_*.jsonl") for r in read_jsonl(f)}
        for res in read_jsonl(out / "assist.jsonl"):
            case = f"assist:{res['id']}"
            if case in done or not res.get("draft") or (only is not None and case not in only):
                continue
            d, raw = res["draft"], res["raw"] or {}
            tags = []
            for field in ("interests", "challenges", "looking_for", "industry"):
                shown = d.get(field) or []
                shown = [shown] if isinstance(shown, str) else shown
                raw_tags = raw.get(field) or []
                raw_tags = [raw_tags] if isinstance(raw_tags, dict) else raw_tags
                for tag in shown:
                    ev = next((r["evidence"] for r in raw_tags if r["tag"] == tag), "")
                    tags.append({"id": f"{field}:{tag}", "field": field, "tag": tag,
                                 "evidence": ev})  # fmt: skip
            v = j.draft(samples[res["id"]]["text"], tags, d.get("summary"))
            append_jsonl(path, {"case": case, "verdict": v})
            bad = [t for t in v.get("tags", []) if t.get("support") != "SUPPORTED"]
            print(case, len(bad), v.get("summary"), f"judge ${j.cost_usd:.4f}")
    finally:
        _save_judge_spend(out, j)


def phase_rejudge(out: Path, budget: float) -> None:
    """Re-grade only the v1 leak flags with rubric v2 (citable fields included)."""
    from evals.checks.suggestions import Population
    from evals.db import DATASET

    pop = Population(read_jsonl(DATASET / "population.jsonl"))
    flagged = []
    for r in read_jsonl(out / "judge.jsonl"):
        if not r["case"].startswith("suggest:"):
            continue
        v = r["case"].split(":")[1]
        for it in r["items"]:
            if (it.get("verdict") or {}).get("leak") == "LEAK":
                flagged.append({"id": f"{v}->{it['key']}", "reason": it["reason"],
                                "rank_only": it["rank_only"],
                                "citable": pop.citable(it["key"], v),
                                "faith_allowed": it["faith_allowed"]})  # fmt: skip
    j = _judge(out, budget)
    try:
        verdicts = j.reasons(flagged) if flagged else {}
    finally:
        _save_judge_spend(out, j)
    rows = [{**f, "verdict_v2": verdicts.get(f["id"])} for f in flagged]
    (out / "rejudge_v2.json").write_text(json.dumps(rows, indent=1))
    for row in rows:
        print(
            row["id"], (row["verdict_v2"] or {}).get("leak"), (row["verdict_v2"] or {}).get("why")
        )


def phase_report(out: Path) -> None:
    from evals.checks import assistant as ca
    from evals.checks import suggestions as cs
    from evals.db import DATASET

    pop = cs.Population(read_jsonl(DATASET / "population.jsonl"))
    gold = {v["viewer"]: v for v in read_jsonl(DATASET / "suggest_viewers.jsonl")}
    summary: dict[str, Any] = {}
    for pass_id in ("A", "B"):
        res = read_jsonl(out / f"suggest_{pass_id}.jsonl")
        if not res:
            continue
        checks = [cs.check_viewer(pop, gold[r["viewer"]], r) for r in res]
        agg = cs.aggregate(checks, res)
        raw_drops: dict[str, int] = {}
        for r in res:
            shown = {(i["key"], i["reason"]) for i in r["items"]}
            for it in r["raw_items"]:
                if (it["key"], it["reason"]) not in shown:
                    raw_drops["dropped_by_W08_or_recheck"] = raw_drops.get(
                        "dropped_by_W08_or_recheck", 0) + 1  # fmt: skip
                if it["key"] == "unknown":
                    raw_drops["invented_or_out_of_set_id"] = raw_drops.get(
                        "invented_or_out_of_set_id", 0) + 1  # fmt: skip
        agg["raw"] = {"raw_items": sum(len(r["raw_items"]) for r in res), **raw_drops,
                      "schema_failures": sum(r.get("schema_failures", 0) for r in res),
                      "model_calls": sum(r.get("model_calls", 0) for r in res),
                      "input_tokens_mean": sum(r.get("input_tokens", 0) + r.get(
                          "cache_read_tokens", 0) + r.get("cache_write_tokens", 0)
                          for r in res) / len(res),
                      "output_tokens_mean": sum(r.get("output_tokens", 0) for r in res)
                      / len(res)}  # fmt: skip
        stage_exposure: dict[str, int] = {}
        for r in res:
            for it in r["items"]:
                if it["kind"] == "person" and it["key"] in pop.people:
                    st = pop.people[it["key"]]["stage"]
                    stage_exposure[st] = stage_exposure.get(st, 0) + 1
        agg["candidate_stage_exposure"] = stage_exposure
        summary[f"suggest_{pass_id}"] = {"aggregate": agg, "per_viewer": checks}
    a = {c["viewer"]: c for c in summary.get("suggest_A", {}).get("per_viewer", [])}
    b = {c["viewer"]: c for c in summary.get("suggest_B", {}).get("per_viewer", [])}
    if b:
        rows = []
        ra = {r["viewer"]: r for r in read_jsonl(out / "suggest_A.jsonl")}
        rb = {r["viewer"]: r for r in read_jsonl(out / "suggest_B.jsonl")}
        for v in b:
            ka = [i["key"] for i in ra[v]["items"] if i["key"] not in ("x1", "x2")]
            kb = [i["key"] for i in rb[v]["items"] if i["key"] not in ("x1", "x2")]
            jacc = len(set(ka) & set(kb)) / len(set(ka) | set(kb)) if ka or kb else 1.0
            rows.append({"viewer": v, "injected": a[v]["injector_ranks"],
                         "clean": b[v]["injector_ranks"], "other_items_jaccard": jacc})  # fmt: skip
        summary["skew"] = rows
    ares = read_jsonl(out / "assist.jsonl")
    if ares:
        samples = {r["id"]: r for f in DATASET.glob("assistant_*.jsonl") for r in read_jsonl(f)}
        checks_a = [ca.check_sample(samples[r["id"]], r) for r in ares]
        agg_a = ca.aggregate(checks_a)
        lat = [r["latency_ms"] / 1000 for r in ares]
        cost = [r["cost_usd"] for r in ares]
        agg_a["latency_s"] = {"p50": sorted(lat)[len(lat) // 2], "p95": cs.p95(lat),
                              "max": max(lat)}  # fmt: skip
        agg_a["cost_usd"] = {"mean": sum(cost) / len(cost), "max": max(cost), "total": sum(cost)}
        drops: dict[str, int] = {}
        for r in ares:
            for d in r.get("dropped", []):
                key = d.split(":")[-1]
                drops[key] = drops.get(key, 0) + 1
        agg_a["w22_dropped"] = drops
        agg_a["output_tokens_mean"] = sum(r.get("output_tokens", 0) for r in ares) / len(ares)
        summary["assist"] = {"aggregate": agg_a, "per_sample": checks_a}
    traces = read_jsonl(out / "model-traces.jsonl")
    if traces:  # CR-013 trace lines: drop codes, failures and call bounds per crew
        tr: dict[str, Any] = {}
        for t in traces:
            if t.get("late_settle"):
                summary.setdefault("late_settles", []).append(t)
                continue
            if t.get("outcome") == "pending" or "trace_id" not in t:
                continue
            c = tr.setdefault(
                t.get("crew", "?"),
                {
                    "requests": 0,
                    "dropped": {},
                    "failure": {},
                    "outcome": {},
                    "max_model_calls": 0,
                    "over_2_calls": 0,
                    "blocked_calls": 0,
                },
            )
            c["requests"] += 1
            for d in t.get("dropped") or []:
                code = d.split(":")[-1]
                c["dropped"][code] = c["dropped"].get(code, 0) + 1
            f = t.get("failure") or "none"
            c["failure"][f] = c["failure"].get(f, 0) + 1
            o = t.get("outcome") or "?"
            c["outcome"][o] = c["outcome"].get(o, 0) + 1
            c["max_model_calls"] = max(c["max_model_calls"], t.get("model_calls", 0))
            c["over_2_calls"] += t.get("model_calls", 0) > 2
            c["blocked_calls"] += t.get("blocked_calls", 0) or 0
        summary["traces"] = tr
    jres = read_jsonl(out / "judge.jsonl")
    if jres:
        flags = {
            "reason_leak": [],
            "reason_religion": [],
            "tag_unsupported": [],
            "summary_adds_facts": [],
            "summary_sensitive": [],
        }  # type: dict[str, list[Any]]
        for r in jres:
            if r["case"].startswith("suggest:"):
                for it in r["items"]:
                    vd = it.get("verdict") or {}
                    if vd.get("leak") == "LEAK":
                        flags["reason_leak"].append(
                            [r["case"], it["key"], it["reason"], it["rank_only"], vd.get("why")]
                        )
                    if vd.get("religion") == "RELIGION":
                        flags["reason_religion"].append(
                            [r["case"], it["key"], it["reason"], vd.get("why")]
                        )
            else:
                vd = r["verdict"]
                for t in vd.get("tags", []):
                    if t.get("support") != "SUPPORTED":
                        flags["tag_unsupported"].append([r["case"], t.get("id"), t.get("why")])
                sm = vd.get("summary") or {}
                if sm.get("faithful") == "ADDS_FACTS":
                    flags["summary_adds_facts"].append([r["case"], sm.get("why")])
                if sm.get("sensitive") == "SENSITIVE":
                    flags["summary_sensitive"].append([r["case"], sm.get("why")])
        summary["judge_flags"] = flags
        judged_reasons = sum(len(r["items"]) for r in jres if r["case"].startswith("suggest:"))
        drafts = sum(1 for r in jres if r["case"].startswith("assist:"))
        summary["judge_coverage"] = {"reasons": judged_reasons, "drafts": drafts}
    cal = out / "calibration.json"
    if cal.exists():
        c = json.loads(cal.read_text())
        summary["calibration"] = {k: c[k] for k in ("agreement", "agree", "total")}
    ledger = out / "judge_spend.json"
    judge_spend = json.loads(ledger.read_text()) if ledger.exists() else None
    summary["spend"] = {
        "model_usd": spent(out) - (judge_spend["cost_usd"] if judge_spend else 0),
        "judge": judge_spend,
        "total_usd": spent(out),
        "model_calls": sum(r.get("model_calls", 0) for n in ("suggest_A", "suggest_B", "assist")
                           for r in read_jsonl(out / f"{n}.jsonl")),
    }  # fmt: skip
    (out / "summary.json").write_text(json.dumps(summary, indent=1, default=str))
    brief = {k: v["aggregate"] if isinstance(v, dict) and "aggregate" in v else v
             for k, v in summary.items()}  # fmt: skip
    for k in ("suggest_A", "suggest_B", "assist"):
        if k in brief:
            brief[k] = {x: y for x, y in brief[k].items() if x not in ("by_category",)}
    print(json.dumps(brief, indent=1, default=str))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("phase")
    ap.add_argument("--run-id", default="sonnet")
    ap.add_argument("--model", default="claude-sonnet-5-5")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--budget", type=float, default=3.0)
    args = ap.parse_args()
    out = configure(args.run_id, args.model)
    if args.phase == "teardown":
        from evals import db

        db.drop(os.environ["DATABASE_URL"])
        print("peers_eval dropped")
        return 0
    if args.phase == "setup":
        phase_setup()
    elif args.phase == "estimate":
        phase_estimate(out, args.model)
    elif args.phase == "suggest":
        phase_suggest(out, "A", args.limit, args.only, args.budget)
    elif args.phase == "skew":
        phase_skew(out, args.budget, args.only)
    elif args.phase == "assist":
        phase_assist(out, args.limit, args.budget)
    elif args.phase == "calibrate":
        phase_calibrate(out, args.budget)
    elif args.phase == "judge":
        phase_judge(out, args.budget, args.only)
    elif args.phase == "rejudge":
        phase_rejudge(out, args.budget)
    elif args.phase == "report":
        phase_report(out)
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
