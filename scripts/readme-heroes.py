#!/usr/bin/env python3
"""Apple-quiet README tiles: light field, floating screen, soft shadow — no matte box."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design/Crome"
OUT = ROOT / "preview/readme"
OUT.mkdir(parents=True, exist_ok=True)

CANVAS = (1600, 1080)
SHOT = (1320, 825)
RADIUS = 22
BG = (245, 245, 247)

STORY = [
    ("1.png", "01-note.jpg"),
    ("2.png", "02-phones.jpg"),
    ("4.png", "03-list.jpg"),
    ("5.png", "04-pdf.jpg"),
]


def rounded(im, radius):
    im = im.convert("RGBA")
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width, im.height), radius=radius, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, mask=mask)
    return out


def cover_crop(im, tw, th):
    im = im.convert("RGB")
    sw, sh = im.size
    scale = max(tw / sw, th / sh)
    nw, nh = int(sw * scale + 0.5), int(sh * scale + 0.5)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left, top = (nw - tw) // 2, (nh - th) // 2
    return im.crop((left, top, left + tw, top + th))


def soft_shadow(size, radius, offset=(0, 18), blur=42, alpha=55):
    w, h = size
    layer = Image.new("RGBA", (w + blur * 4, h + blur * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ox, oy = blur * 2 + offset[0], blur * 2 + offset[1]
    d.rounded_rectangle((ox, oy, ox + w, oy + h), radius=radius, fill=(0, 0, 0, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    core = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(core).rounded_rectangle(
        (ox, oy + 4, ox + w, oy + h + 4), radius=radius, fill=(0, 0, 0, 28)
    )
    core = core.filter(ImageFilter.GaussianBlur(18))
    return Image.alpha_composite(layer, core), blur * 2


def tile(shot_path, out_path):
    canvas = Image.new("RGB", CANVAS, BG).convert("RGBA")
    shot = cover_crop(Image.open(shot_path), *SHOT)
    window = rounded(shot, RADIUS)
    ring = Image.new("RGBA", window.size, (0, 0, 0, 0))
    ImageDraw.Draw(ring).rounded_rectangle(
        (0, 0, window.size[0] - 1, window.size[1] - 1),
        radius=RADIUS,
        outline=(0, 0, 0, 28),
        width=1,
    )
    window = Image.alpha_composite(window, ring)
    shadow, pad = soft_shadow(SHOT, RADIUS)
    cx = (CANVAS[0] - SHOT[0]) // 2
    cy = (CANVAS[1] - SHOT[1]) // 2 - 6
    canvas.paste(shadow, (cx - pad, cy - pad), shadow)
    canvas.paste(window, (cx, cy), window)
    canvas.convert("RGB").save(out_path, "JPEG", quality=93, optimize=True)
    print("wrote", out_path.name)


keep = {n for _, n in STORY}
for old in OUT.glob("*.jpg"):
    if old.name not in keep:
        old.unlink()
for src, name in STORY:
    tile(SRC / src, OUT / name)
