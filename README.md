# Dashboard Review

The Main Event dashboards, with a review layer on top for the team.

Only the dashboards are here. The storefront editor is left out: storefronts are set up for people, not built
from the dashboard. The public site's top bar is hidden and its pages send you back to a dashboard.

A first visit starts with a guide: it walks the person through their own dashboard one feature at a time
(look at it, grade it, say if it stays, write anything, Next), with a bar showing how far they are. Everything
else stays available in the panel's other tabs.

Each person signs in with their own passcode and:

- uses the dashboards the way they normally would (sample data, nothing real),
- grades each feature 1 to 5 and marks it Keep, Improve, Combine or Cut,
- taps any feature, or anything on a screen, and writes how they feel about it. Once sent it leaves their screen and goes to the owner only,
- reviews two versions, Desktop and Phone. On a phone the site shows the phone version. On a computer a switch
  shows the phone version in a phone sized frame. Grades, calls, decisions and layouts are kept for each version.
  The phone version starts as a copy of the desktop one and keeps its own once it is changed,
- moves whole sections around on the live screen (drag a section by its tag, or tap its arrows). The order is
  kept per screen, per person, for Desktop and for Phone, and the owner can look at anyone's,
- arranges each dashboard on a drag and drop board (sections, tabs, accordions, combine, cut, new ideas)
  and previews the result as a real menu.

The panel has a Sign out button, and anyone who leaves the site untouched for ten minutes is signed out and
has to type their passcode again (`IDLE_SECONDS` changes how long).

Each reviewer is sent their own review only. Nobody on the team sees anyone else's grades, calls, comments or
layouts. The owner sees everyone's.

The owner also gets:

- **People**: add someone, get their passcode once, reset it or turn it off.
  Passcodes can also be made ahead of time with `tools/make_seats.py`: each works for one person, who types
  their name the first time. Only a slow, salted hash of each is kept, in `seats.json`.
- **Results**: everyone's grades and calls in one table, with a **decision column** only the owner sees
  and sets, and a CSV download.
- **What is new**: a count of the comments, grades and layouts that came in since the owner last cleared it,
  a filter that shows only those, and Mark all read.

## What is in here

| Path | What it is |
| --- | --- |
| `server.py` | The whole server: sign in, the saved reviews, and the site's files (served only to people signed in). |
| `login.html` | The passcode page. |
| `site/` | The dashboards (a built copy of the platform's clickable preview) and the review layer. |
| `site/review.js` | The review panel, layout board, preview, results and people screens. |
| `site/review-data.js` | The feature list and each board's starting groups. Built by `tools/build_data.py`. |
| `tools/` | Scripts that rebuild the feature list and bring in a newer build of the dashboards. |
| `tests/` | An end to end check that signs in as the owner and a reviewer and uses everything. |
| `render.yaml` | Hosting setup. |

## Settings

| Name | What it does |
| --- | --- |
| `OWNER_CODE` | The owner's passcode. Without it nobody can sign in. |
| `SESSION_SECRET` | Long random text. Keep it the same between releases, or everyone is signed out and every passcode stops working. |
| `MONGO_URL` | The database. Without it everything is kept in a file that the next release wipes; the People screen warns about that. |
| `DB_NAME` | Database name. Default `dashboard_review`. |

Passcodes are never stored. Only a fingerprint is kept, so a lost passcode is replaced with a new one.

## Run it on your computer

```
pip install -r requirements.txt
OWNER_CODE=MYCODE123 SESSION_SECRET=anything uvicorn server:app --port 8770
```

Open http://localhost:8770 and type the owner passcode.

## Check it

```
pip install playwright && playwright install chromium
bash tests/run.sh
```

## Update the dashboards or the feature list

See `tools/README.md`.

## Taking the whole review off the site

`/_rv/export` hands out everyone's grades, calls, comments and layouts in one block, locked to the owner's key. It is off until `EXPORT_PUBLIC_KEY` is set on the host.

```
python tools/export_key.py /safe/place/review-export.key     # makes the pair once, prints the public key for the host
python tools/open_export.py /safe/place/review-export.key export.txt review.json
```

The private key stays off the server and out of this repo. Pushing the branch `pull-export` runs the workflow "Export", which fetches the block from the live site and leaves it on the branch `export-data`. No passcodes or fingerprints are in it.

## Pages that only ran on real data

Staff, Verified organizer and Refer an organizer were built straight against the backend, so on sample data they sat on "Loading". `tools/review_events.py` now lets them load in this build, and `site/more.js` answers them. Event videos and Event studio had the same gap (no sample answer), and `site/more.js` answers those too. The studio turns the camera on the way the real one does; the picture stays in the browser and Go live is not saved. The staff answers come from the platform's own staff code run on an in memory database:

```
python tools/sample_pages.py /path/to/platform site/more.js
```

`tests/pages.py` opens every page a feature points at and fails on one that is still loading, could not load, opens on a dead end or asks the sample data for something it has no answer for. It runs with the other tests. Pages it has found and that are not fixed yet sit in its `KNOWN` list.
