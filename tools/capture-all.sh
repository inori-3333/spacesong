#!/usr/bin/env bash
# Capture the full review set: title, gameplay, and every gallery model.
#   tools/capture-all.sh [out_dir] [session]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-/tmp/spacesong-review}"
SESSION="${2:-review}"
BASE="http://127.0.0.1:8123"
mkdir -p "$OUT"
CB="cb=$(date +%s)"
shot() { tools/shot.sh "$SESSION" "$1" "$OUT/$2" "${3:-4}" "${4:-1280}" "${5:-720}" >/dev/null; }

shot "$BASE/index.html?hq=1&$CB" title.png 5
shot "$BASE/index.html?autostart=1&seed=7&drive=1&hq=1&$CB" game.png 6
shot "$BASE/index.html?autostart=1&seed=7&drive=boost&hq=1&$CB" game-boost.png 6
for m in ship asteroid station beacon gate wraith derelict shard pickup; do
  shot "$BASE/gallery.html?model=$m&spin=0&yaw=0.9&$CB" "model-$m.png" 4
done
shot "$BASE/gallery.html?model=ship&spin=0&yaw=3.6&elev=0.14&$CB" model-ship-rear.png 4
shot "$BASE/gallery.html?model=ship&spin=0&yaw=1.6&elev=0.55&$CB" model-ship-top.png 4
PWCLI="${PWCLI:-$HOME/.cc-switch/skills/playwright/scripts/playwright_cli.sh}"
"$PWCLI" -s="$SESSION" eval "JSON.stringify({errors:window.__ssErrors||[], info:(window.SpacesongGL&&SpacesongGL._info)?SpacesongGL._info():null})" > "$OUT/errors.json" 2>/dev/null || true
echo "$OUT"
