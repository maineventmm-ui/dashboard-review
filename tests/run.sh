#!/bin/bash
# Starts a throwaway copy on port 8770 with an empty data file, runs the end to end check, stops it.
cd "$(dirname "$0")/.."
rm -f /tmp/dr-test.json
OWNER_CODE="OWNR-TEST-2026" SESSION_SECRET=test DATA_FILE=/tmp/dr-test.json python3 -m uvicorn server:app --port 8770 > /tmp/dr-server.log 2>&1 &
PID=$!
for i in $(seq 1 40); do curl -s -o /dev/null localhost:8770/healthz && break; sleep 0.5; done
python3 tests/e2e.py http://localhost:8770 "${1:-/tmp}"; RC=$?
kill $PID
exit $RC
