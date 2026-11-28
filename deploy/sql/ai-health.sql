-- AI health from model_traces (evals.md §7 thresholds; CR-013). Read-only; ids and counts only.
-- Run in the Supabase SQL editor, or: psql "$DATABASE_URL" -f deploy/sql/ai-health.sql
-- `pending` rows are reservations in flight: excluded from rates and latency, included in spend.

-- 1. Spend against the in-app cap (alert at >= 80% of AI_SPEND_CAP_USD = 17 -> US$13.60).
SELECT round(sum(cost_usd), 4)                                        AS spend_usd_incl_reserved,
       round(sum(cost_usd) FILTER (WHERE outcome <> 'pending'), 4)    AS spend_usd_settled,
       round(sum(cost_usd) / 17 * 100, 1)                             AS pct_of_17_cap,
       count(*) FILTER (WHERE outcome = 'pending')                    AS pending_now
FROM model_traces;

-- 2. Per crew, last 24 h: cost, latency, fallback, schema failures, call-count breaches.
SELECT crew,
       count(*)                                                       AS requests,
       round(avg(cost_usd), 4)                                        AS mean_cost,      -- suggest <= 0.05, assist <= 0.01
       round(max(cost_usd), 4)                                        AS max_cost,       -- suggest <= 0.08
       percentile_cont(0.5)  WITHIN GROUP (ORDER BY latency_ms)       AS p50_ms,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)       AS p95_ms,         -- suggest <= 15000, assist <= 10000
       round(100.0 * count(*) FILTER (WHERE outcome = 'fallback') / count(*), 1) AS fallback_pct,  -- alert > 5
       count(*) FILTER (WHERE schema_failures > 0)                    AS with_schema_failure,
       count(*) FILTER (WHERE model_calls > 2)                        AS over_two_calls  -- alert > 0 (EV-002)
FROM model_traces
WHERE outcome <> 'pending' AND created_at > now() - interval '24 hours'
GROUP BY crew;

-- 3. Fallback codes, last 24 h (busy, call_budget, spend cap, breaker, timeout ...).
SELECT crew, fallback_code, count(*)
FROM model_traces
WHERE outcome = 'fallback' AND created_at > now() - interval '24 hours'
GROUP BY crew, fallback_code ORDER BY count(*) DESC;

-- 4. Guardrail drops by reason, last 24 h (alert if leak codes exceed 2% of raw items).
SELECT crew, reason, count(*)
FROM model_traces, json_array_elements_text(dropped) AS reason
WHERE created_at > now() - interval '24 hours'
GROUP BY crew, reason ORDER BY count(*) DESC;

-- 5. Assistant review outcomes (accept / edit / discard rates).
SELECT review_outcome, count(*)
FROM model_traces
WHERE crew LIKE 'profile%' AND outcome <> 'pending'
GROUP BY review_outcome;
