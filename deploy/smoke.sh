#!/usr/bin/env bash
# Post-deploy HTTP smoke checks (deploy.md §8, steps A-6 and S-1 to S-4). Read-only: no sign-in, no writes,
# no model call. Browser checks (sign-in, CAFE42, Suggest, admin approve) are in deploy.md.
#
#   FRONTEND_URL=https://<app>.vercel.app BACKEND_URL=https://<svc>.up.railway.app \
#   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<publishable/anon key> \
#   deploy/smoke.sh
#
# SUPABASE_* are optional; without them the SEC-004 check is skipped. The anon key is a
# public key, but do not paste it into artifacts.
set -uo pipefail
: "${FRONTEND_URL:?set FRONTEND_URL}" "${BACKEND_URL:?set BACKEND_URL}"
fail=0
ok()  { printf 'PASS  %s\n' "$1"; }
bad() { printf 'FAIL  %s\n' "$1"; fail=1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
hdrs() { curl -s -D - -o /dev/null "$@" | tr -d '\r'; }

[ "$(code "$BACKEND_URL/healthz")" = 200 ] && ok "backend /healthz 200" || bad "backend /healthz"
[ "$(code "$FRONTEND_URL/api/healthz")" = 200 ] && ok "frontend /api rewrite reaches backend" || bad "/api/healthz through the rewrite"
[ "$(code "$FRONTEND_URL/api/me/profile")" = 401 ] && ok "gated route without a session is 401" || bad "gated route without a session"

page=$(hdrs "$FRONTEND_URL/login")
grep -qi '^content-security-policy:.*frame-ancestors .none.' <<<"$page" && ok "CSP present" || bad "CSP missing"
grep -qi '^content-security-policy:.*unsafe-eval' <<<"$page" && bad "CSP has 'unsafe-eval' (development build deployed?)" || ok "CSP has no 'unsafe-eval'"
grep -qi '^strict-transport-security: max-age=' <<<"$page" && ok "HSTS present" || bad "HSTS missing"
grep -qi '^x-frame-options: DENY' <<<"$page" && ok "X-Frame-Options DENY" || bad "X-Frame-Options"
grep -qi '^x-content-type-options: nosniff' <<<"$(hdrs "$FRONTEND_URL/api/healthz")" && ok "nosniff on /api/*" || bad "nosniff on /api/*"

evil=$(hdrs -H 'Origin: https://evil.example' "$BACKEND_URL/healthz")
grep -qi '^access-control-allow-origin:' <<<"$evil" && bad "CORS allows a foreign origin" || ok "CORS refuses a foreign origin"
own=$(hdrs -H "Origin: $FRONTEND_URL" "$BACKEND_URL/healthz")
grep -qi "^access-control-allow-origin: $FRONTEND_URL\$" <<<"$own" && ok "CORS allows exactly the frontend origin" || bad "ALLOWED_ORIGINS does not match $FRONTEND_URL"

if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_ANON_KEY:-}" ]; then
  c=$(code -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" "$SUPABASE_URL/rest/v1/alembic_version?select=*")
  [ "$c" != 200 ] && ok "Supabase anon REST refused (HTTP $c, SEC-004)" || bad "Supabase anon REST returned 200: Data API is on (SEC-004)"
else
  printf 'SKIP  Supabase anon REST check (set SUPABASE_URL and SUPABASE_ANON_KEY)\n'
fi

printf 'INFO  backend /docs is HTTP %s (SEC-011, informational)\n' "$(code "$BACKEND_URL/docs")"
exit $fail
