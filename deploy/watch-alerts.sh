#!/usr/bin/env bash
# Demo-window log alerts (security.md SEC-010, evals.md §7 "Circuit breaker" and "Trace writes").
# Railway has no log-string alerting on the Hobby plan (to confirm), so this tails the backend
# deploy logs through the Railway CLI and raises a desktop notification on any alert line.
# Needs `railway login` and `railway link` (operator) first. Run during the demo window:
#   deploy/watch-alerts.sh            # service name defaults to "backend"
set -uo pipefail
SERVICE="${1:-backend}"
PATTERN='ALERT |AI spend cap reached|AI in-flight cap reached|AI circuit breaker opened|Traceback'
railway logs --service "$SERVICE" 2>&1 | grep --line-buffered -E "$PATTERN" | while IFS= read -r line; do
  printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$line"
  if command -v osascript >/dev/null; then
    osascript -e "display notification \"${line//\"/\'}\" with title \"Peers backend alert\"" >/dev/null 2>&1
  fi
done
