#!/bin/zsh
set -eu

ROOT=${0:A:h:h}
PORT=1439
LOG="$ROOT/../../.local-work/library-dom-vite.log"
HTML="$ROOT/../../.local-work/library-dom-result.html"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

mkdir -p "${LOG:h}"
"$ROOT/node_modules/.bin/vite" --host 127.0.0.1 --port "$PORT" --strictPort >"$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM

for _ in {1..50}; do
  if curl -fsS "http://127.0.0.1:$PORT/tests/browser/library-drag.html" >/dev/null; then break; fi
  sleep 0.1
done

"$CHROME" --headless=new --disable-gpu --no-sandbox --virtual-time-budget=4000 \
  --dump-dom "http://127.0.0.1:$PORT/tests/browser/library-drag.html" >"$HTML"

rg -q 'data-status="passed"' "$HTML"
printf 'library DOM drag test passed\n'
