#!/usr/bin/env bash
# Run pgTAP tests in supabase/tests against the local Supabase database.
# (The CLI's `supabase test db` bind-mounts the project folder, which Colima
# can't see when the project lives outside $HOME, so we pipe the files in.)
set -uo pipefail
cd "$(dirname "$0")/.."
container=$(docker ps --format '{{.Names}}' | grep -E '^supabase_db_' | head -1)
[ -n "$container" ] || { echo "local Supabase is not running (npx supabase start)"; exit 1; }
status=0
for f in supabase/tests/*.sql; do
  out=$(docker exec -i "$container" psql -U postgres -d postgres -X -q -t -A -v ON_ERROR_STOP=1 < "$f" 2>&1)
  rc=$?
  echo "== $f"
  echo "$out" | grep -vE '^\s*$'
  if [ $rc -ne 0 ] || echo "$out" | grep -qE '^not ok|Looks like|ERROR'; then status=1; fi
done
[ $status -eq 0 ] && echo "ALL DB TESTS PASSED" || echo "DB TESTS FAILED"
exit $status
