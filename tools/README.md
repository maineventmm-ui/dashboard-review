# Keeping the review site current

## The feature list

`rows.py` is the list: area, feature, page, who uses it, and what it does. Edit it, then:

```
python tools/build_data.py /path/to/PLATFORM/app/frontend/src/preview/dash/core.js
```

That rewrites `site/review-data.js`. Feature ids come from the page address, so reviews already saved
stay attached as long as the page address doesn't change.

## A newer build of the dashboards

`site/static/js/app.js`, `site/static/css/app.css`, `site/rec.js` and `site/img/` are a built copy of the
platform's clickable preview. To refresh them, in the platform repository:

```
python /path/to/dashboard-review/tools/review_events.py . /path/to/dashboard-review/site/rec.js
cd app/frontend && TKZ_RELEASE=1 CI=false GENERATE_SOURCEMAP=false npx craco build
bash preview-tools/assemble.sh
node preview-tools/obf.js preview-tools/site/static/js/app.js /tmp/app.js
```

then copy `/tmp/app.js` to `site/static/js/app.js` and `preview-tools/site/static/css/app.css` to
`site/static/css/app.css` here. `site/shim.js` answers the dashboards' data calls from `rec.js`; the copy
here has two changes from the platform's: the review panel replaces the view switcher, and the Box Office
home has its own sample data.

When the build is copied over, put the platform checkout back: `git checkout -- app/frontend/src`.

## The sample events and their pictures

`review_events.py` lines the sample events up for this site before the build: Main Event's own shows keep
their names on every page, and each event shows one picture everywhere. `real_art.py` sets the pictures in
`site/img/`: an artist photo or one of the loaded flyers per event, never a made up flyer. A loaded flyer
only goes on an event that carries its name. To use a show's real flyer, drop the file in `site/img/`,
point that show at it in `real_art.py`, and run `python tools/real_art.py`. No rebuild is needed for that.
