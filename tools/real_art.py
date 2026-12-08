"""Event artwork on the review site: every event shows an artist photo or one of the loaded flyers.

The dashboards ask for sample artwork by file name (flyer-rnb.jpg, club-purple.jpg, ...). This script fills each of
those names with a real flyer or artist photo from site/img, cut to the shape the page expects.
Run from the repository root:  python tools/real_art.py
Change the pairs below to change which picture an event gets."""
import json
from pathlib import Path
from PIL import Image

IMG = Path(__file__).resolve().parent.parent / "site" / "img"
SHAPES = Path(__file__).resolve().parent / "art_shapes.json"   # the size each name had before it was first replaced

# name the dashboards ask for -> the real picture it shows, and where to hold the cut (0 top, 0.5 middle)
PAIRS = {
    # Main Event's own shows: an artist photo, so nothing printed on the picture names a different party
    "flyer-rnb": ("f-sza", 0.2), "fl-crawl-midtown": ("p-gucci", 0.2), "flyer-brunch": ("p-newedition", 0.2), "flyer-hbcu": ("p-moneybagg", 0.2),
    "fl-nodaysoff": ("rw-painting", 0.5), "r-roof": ("rw-painting", 0.5), "fl-bubbles": ("p-dejloaf", 0.2), "fl-soulfood-atl": ("p-rodwave", 0.2),
    "fl-brunchclub": ("bone-thugs", 0.3), "ev-wnl": ("artist-lox", 0.3), "ev-velvet": ("artist-dejloaf", 0.3),
    # the venues' own nights and other promoters' nights
    "ev-rnbthu": ("artist-newedition", 0.3), "ev-noirfri": ("artist-gucci", 0.3), "ev-noirsat": ("artist-rodwave", 0.3),
    "ev-qcf": ("p-wutang", 0.2), "ev-satsocial": ("artist-moneybagg", 0.3),
    # the loaded flyers, each on the event that carries its name (tools/review_events.py names them)
    "fl-holiday": ("rf-gaga", 0.5), "ev-neosoul": ("rf-miley", 0.5), "ev-takeover": ("rf-tokischa", 0.5),
    "co-fr-dayshift": ("rf-badbunny", 0.5), "co-fr-pinksunday": ("rf-sabrina", 0.5), "co-fr-rotation": ("rf-calvin", 0.5), "co-fr-throwback": ("rf-karolg", 0.5), "co-fr-holiday": ("rf-rauw", 0.5),
    # sample art the dashboards no longer ask for, kept real for the pages around them
    "fl-soulfood-cle": ("bone-thugs", 0.3), "fl-crawl-southend": ("artist-lox", 0.3), "fl-crawl-htx": ("artist-wutang", 0.3), "fl-crawl-fells": ("p-gucci", 0.2),
    "fl-crawl-ohiocity": ("p-rodwave", 0.2), "fl-crawl-durham": ("p-moneybagg", 0.2),
    "club-magenta": ("artist-gucci", 0.3), "club-purple": ("artist-lox", 0.3), "concert-violet": ("artist-rodwave", 0.3), "concert-red": ("artist-wutang", 0.3),
    "concert-gold": ("p-wutang", 0.3), "concert-rose": ("artist-sza", 0.2), "concert-teal": ("artist-dejloaf", 0.3), "concert-blue": ("artist-moneybagg", 0.3),
    "concert-amber": ("p-lox", 0.3), "f-crowd": ("f-lox", 0.2), "orchestra": ("artist-gucci", 0.3), "summit": ("artist-newedition", 0.3),
    "conference-gold": ("artist-moneybagg", 0.3), "conference-green": ("bone-thugs", 0.3), "conference-blue": ("artist-goggins", 0.3),
    "r-dj": ("artist-newedition", 0.3), "r-bottles": ("artist-sza", 0.2), "earth-night": ("artist-wutang", 0.3),
    "co-bp-block": ("p-lox", 0.3), "co-bp-cookout": ("p-wutang", 0.3), "co-bp-pool": ("artist-sza", 0.2), "co-bp-skate": ("artist-lox", 0.3),
    "co-hz-dj": ("p-newedition", 0.2), "co-hz-picnic": ("artist-gucci", 0.3), "co-hz-plate": ("artist-dejloaf", 0.3), "co-hz-sax": ("artist-rodwave", 0.3),
}
# pictures this site adds for one event each (no sample file to take the shape from): width, height
NEW = {"ev-wnl": (1600, 900), "ev-velvet": (1600, 900), "ev-rnbthu": (1600, 900), "ev-noirfri": (1600, 900), "ev-noirsat": (1600, 900), "ev-satsocial": (1600, 900),
       "ev-qcf": (822, 1100), "ev-neosoul": (822, 1100), "ev-takeover": (640, 800)}

shapes = json.loads(SHAPES.read_text()) if SHAPES.exists() else {}
for name, (src, hold) in PAIRS.items():
    target = IMG / f"{name}.jpg"
    if name not in shapes:
        shapes[name] = list(NEW[name]) if name in NEW else list(Image.open(target).size)
    w, h = shapes[name]
    im = Image.open(IMG / f"{src}.jpg").convert("RGB")
    scale = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * scale)), max(h, round(im.height * scale))), Image.LANCZOS)
    left, top = (im.width - w) // 2, round((im.height - h) * hold)
    im.crop((left, top, left + w, top + h)).save(target, quality=88, optimize=True)
SHAPES.write_text(json.dumps(shapes, indent=1, sort_keys=True))
print(len(PAIRS), "pictures set")
