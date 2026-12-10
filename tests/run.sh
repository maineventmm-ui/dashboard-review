#!/bin/bash
# Starts a throwaway copy on port 8770 with an empty data file, runs the end to end check, stops it.
cd "$(dirname "$0")/.."
rm -f /tmp/dr-test.json
python3 - <<'PY'
import hashlib, json
salt = bytes.fromhex("00112233445566778899aabbccddeeff")
json.dump({"salt": salt.hex(), "iter": 1000, "seats": {"seat-test01": hashlib.pbkdf2_hmac("sha256", b"SEATTEST2345", salt, 1000).hex(), "seat-test02": hashlib.pbkdf2_hmac("sha256", b"SEATNAME2345", salt, 1000).hex()}, "names": {"seat-test02": "AZ"}}, open("/tmp/dr-seats.json", "w"))
PY
rm -f /tmp/dr-export.key
EXPORT_PUBLIC_KEY="$(python3 tools/export_key.py /tmp/dr-export.key)" OWNER_CODE="OWNR-TEST-2026" SESSION_SECRET=test DATA_FILE=/tmp/dr-test.json SEATS_FILE=/tmp/dr-seats.json IDLE_SECONDS=1800 python3 -m uvicorn server:app --port 8770 > /tmp/dr-server.log 2>&1 &
PID=$!
for i in $(seq 1 40); do curl -s -o /dev/null localhost:8770/healthz && break; sleep 0.5; done
python3 tests/e2e.py http://localhost:8770 "${1:-/tmp}"; RC=$?
# every page a feature opens shows something (prints only the ones that don't)
python3 tests/pages.py http://localhost:8770 OWNR-TEST-2026 | grep -v "^PASS"; RC3=${PIPESTATUS[0]}
kill $PID
# being signed out after a quiet stretch, on a second copy with a short limit
rm -f /tmp/dr-idle.json
OWNER_CODE="OWNR-TEST-2026" SESSION_SECRET=test DATA_FILE=/tmp/dr-idle.json IDLE_SECONDS=6 python3 -m uvicorn server:app --port 8771 > /tmp/dr-idle.log 2>&1 &
PID=$!
for i in $(seq 1 40); do curl -s -o /dev/null localhost:8771/healthz && break; sleep 0.5; done
python3 tests/idle.py http://localhost:8771; RC2=$?
kill $PID
[ $RC -eq 0 ] && [ $RC2 -eq 0 ] && [ $RC3 -eq 0 ]; exit $?
