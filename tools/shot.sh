#!/usr/bin/env bash
# Screenshot helper for visual review.
#   tools/shot.sh <session> <url> <out.png> [wait_seconds] [width] [height]
# Requires the local server:  python3 -m http.server 8123
set -euo pipefail
PWCLI="${PWCLI:-$HOME/.cc-switch/skills/playwright/scripts/playwright_cli.sh}"
session="${1:?session}"
url="${2:?url}"
out="${3:?out png}"
wait_s="${4:-6}"
w="${5:-1280}"
h="${6:-720}"
mkdir -p "$(dirname "$out")"
"$PWCLI" -s="$session" open "$url" --browser chrome >/dev/null 2>&1
"$PWCLI" -s="$session" resize "$w" "$h" >/dev/null 2>&1
sleep "$wait_s"
"$PWCLI" -s="$session" screenshot --filename="$out" >/dev/null 2>&1
printf '%s\n' "$out"
