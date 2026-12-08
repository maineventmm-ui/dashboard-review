"""Event artwork on the review site: every event shows a real flyer or an artist photo.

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
    # flyers
    "flyer-rnb": ("f-sza", 0.2), "fl-crawl-midtown": ("rf-badbunny", 0.5), "flyer-brunch": ("rf-sabrina", 0.5), "flyer-hbcu": ("rf-rauw", 0.5),
    "fl-nodaysoff": ("rw-painting", 0.5), "fl-bubbles": ("rf-karolg", 0.5), "fl-holiday": ("rf-gaga", 0.5), "fl-brunchclub": ("rf-miley", 0.5),
    "fl-soulfood-atl": ("artist-sza", 0.2), "fl-soulfood-cle": ("p-dejloaf", 0.2),
    "fl-crawl-southend": ("rf-calvin", 0.5), "fl-crawl-htx": ("rf-tokischa", 0.5), "fl-crawl-fells": ("p-gucci", 0.2), "fl-crawl-ohiocity": ("p-rodwave", 0.2), "fl-crawl-durham": ("p-moneybagg", 0.2),
    "co-fr-dayshift": ("rf-calvin", 0.5), "co-fr-holiday": ("rf-gaga", 0.5), "co-fr-pinksunday": ("rf-karolg", 0.5), "co-fr-rotation": ("rf-tokischa", 0.5), "co-fr-throwback": ("rf-rauw", 0.5),
    # wide event pictures
    "club-magenta": ("artist-gucci", 0.3), "club-purple": ("artist-lox", 0.3), "concert-violet": ("artist-rodwave", 0.3), "concert-red": ("artist-wutang", 0.3),
    "concert-gold": ("p-wutang", 0.3), "concert-rose": ("artist-sza", 0.2), "concert-teal": ("artist-dejloaf", 0.3), "concert-blue": ("artist-moneybagg", 0.3),
    "concert-amber": ("p-lox", 0.3), "f-crowd": ("f-lox", 0.2), "orchestra": ("artist-gucci", 0.3), "summit": ("artist-newedition", 0.3),
    "conference-gold": ("artist-moneybagg", 0.3), "conference-green": ("bone-thugs", 0.3), "conference-blue": ("artist-goggins", 0.3),
    # gig cards and the collectives' events
    "r-dj": ("artist-newedition", 0.3), "r-bottles": ("rf-sabrina", 0.5), "r-roof": ("rf-badbunny", 0.5), "earth-night": ("artist-wutang", 0.3),
    "co-bp-block": ("p-lox", 0.3), "co-bp-cookout": ("p-wutang", 0.3), "co-bp-pool": ("rf-miley", 0.5), "co-bp-skate": ("rf-sabrina", 0.5),
    "co-hz-dj": ("p-newedition", 0.2), "co-hz-picnic": ("rf-badbunny", 0.5), "co-hz-plate": ("artist-dejloaf", 0.3), "co-hz-sax": ("artist-rodwave", 0.3),
}

shapes = json.loads(SHAPES.read_text()) if SHAPES.exists() else {}
for name, (src, hold) in PAIRS.items():
    target = IMG / f"{name}.jpg"
    if name not in shapes:
        shapes[name] = list(Image.open(target).size)
    w, h = shapes[name]
    im = Image.open(IMG / f"{src}.jpg").convert("RGB")
    scale = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * scale)), max(h, round(im.height * scale))), Image.LANCZOS)
    left, top = (im.width - w) // 2, round((im.height - h) * hold)
    im.crop((left, top, left + w, top + h)).save(target, quality=88, optimize=True)
SHAPES.write_text(json.dumps(shapes, indent=1, sort_keys=True))
print(len(PAIRS), "pictures set")
