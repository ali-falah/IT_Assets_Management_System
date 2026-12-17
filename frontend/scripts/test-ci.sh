#!/usr/bin/env bash
set -uo pipefail

log=$(mktemp)
timeout 180s npm test -- --watch=false --browsers=ChromeHeadless --progress=false 2>&1 | tee "$log"
status=${PIPESTATUS[0]}

if [ "$status" -eq 0 ]; then
  rm -f "$log"
  exit 0
fi

# Brave/Karma can remain alive after a successful single run. Accept the
# timeout only when the complete suite explicitly reported success.
if [ "$status" -eq 124 ] \
  && ! grep -q 'FAILED' "$log" \
  && grep -Eq 'TOTAL: [0-9]+ SUCCESS' "$log"; then
  rm -f "$log"
  exit 0
fi

rm -f "$log"
exit "$status"
