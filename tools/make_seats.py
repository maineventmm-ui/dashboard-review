"""Make team passcodes ahead of time, before the site is up.

    python tools/make_seats.py 8 /somewhere/private/passcodes.txt

Writes the passcodes to that file (hand them out from there, then delete it) and writes seats.json here, which
holds only a slow, salted hash of each one. Each passcode works for one person: the first time it is used the
site asks for their name and from then on it is theirs. The owner sees them under People and can turn one off
or give out a new one. Running this again replaces every passcode that has not been used yet. To make a passcode for
a named person, add them under "names" in seats.json, next to that passcode's seat.
"""
import hashlib, json, secrets, sys
from pathlib import Path

ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
ITER = 200_000
n, out = int(sys.argv[1]), Path(sys.argv[2])
salt = secrets.token_bytes(16)
codes, seats = [], {}
for i in range(1, n + 1):
    raw = "".join(secrets.choice(ALPHABET) for _ in range(12))
    codes.append("-".join(raw[j:j + 4] for j in (0, 4, 8)))
    seats[f"seat-{secrets.token_hex(3)}"] = hashlib.pbkdf2_hmac("sha256", raw.encode(), salt, ITER).hex()
(Path(__file__).resolve().parent.parent / "seats.json").write_text(json.dumps({"salt": salt.hex(), "iter": ITER, "seats": seats}, indent=1) + "\n")
lines = ["DASHBOARD REVIEW", "Team passcodes", ""]
lines += [f"Passcode {i}:  {c}" for i, c in enumerate(codes, 1)]
lines += ["", "How they work",
          "Give one passcode to each person. One passcode is for one person only.",
          "The first time they sign in, the site asks for their name. After that the passcode is theirs.",
          "Dashes, spaces and lower case are all fine when they type it.",
          "You see everyone under People in the review panel. From there you can turn a passcode off or give someone a new one.",
          "", "Keep this file private. Cross off each passcode as you hand it out, and delete the file when they are all given out."]
out.write_text("\n".join(lines) + "\n")
print(n, "passcodes written to", out.name)
