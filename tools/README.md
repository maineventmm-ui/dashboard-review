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
cd app/frontend && TKZ_RELEASE=1 CI=false GENERATE_SOURCEMAP=false npx craco build
bash preview-tools/assemble.sh
node preview-tools/obf.js preview-tools/site/static/js/app.js /tmp/app.js
```

then copy `/tmp/app.js` to `site/static/js/app.js` and `preview-tools/site/static/css/app.css` to
`site/static/css/app.css` here. `site/shim.js` answers the dashboards' data calls from `rec.js`; the copy
here has two changes from the platform's: the review panel replaces the view switcher, and the Box Office
home has its own sample data.
