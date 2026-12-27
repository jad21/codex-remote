#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d /tmp/remoto-env-test.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
printf '%s\n' '# synthetic fixture only' 'SYNTHETIC_FCM_PROJECT=local-fixture' 'export SYNTHETIC_FCM_PATH="/tmp/service account.json"' 'SYNTHETIC_EQUALS=left=right' "SYNTHETIC_COMMAND=\$(touch $tmp/should-not-run)" > "$tmp/.env"
"$root/scripts/export-dotenv.sh" "$tmp/.env" bash -c 'test "$SYNTHETIC_FCM_PROJECT" = local-fixture && test "$SYNTHETIC_FCM_PATH" = "/tmp/service account.json" && test "$SYNTHETIC_EQUALS" = left=right && test -n "$SYNTHETIC_COMMAND"'
test ! -e "$tmp/should-not-run"
printf '%s\n' 'SYNTHETIC INVALID LINE' > "$tmp/invalid.env"
if "$root/scripts/export-dotenv.sh" "$tmp/invalid.env" true >/dev/null 2>&1; then
  printf '%s\n' 'invalid dotenv syntax was accepted' >&2
  exit 1
fi
