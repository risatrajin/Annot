#!/usr/bin/env python3
"""Uniform README tiles from design/Crome — same canvas, same 16:10 card."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design/Crome"
OUT = ROOT / "preview/readme"
OUT.mkdir(parents=True, exist_ok=True)

CANVAS = (1600, 1080)
CARD = (1400, 875)
RADIUS = 28
INSET = 20
STOPS = [(36, 28, 32), (170, 115, 105), (75, 58, 70), (210, 165, 145), (55, 45, 52)]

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


def atmosphere(w, h, stops):
    img = Image.new("RGB", (w, h), stops[0])
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for cx, cy, scale, col, alpha in [
        (-0.05, -0.15, 1.05, stops[1], 200),
        (0.55, -0.1, 1.0, stops[2], 180),
        (-0.1, 0.55, 1.15, stops[3], 170),
        (0.6, 0.5, 1.1, stops[4], 190),
    ]:
        r = int(min(w, h) * scale)
        x, y = int(cx * w), int(cy * h)
        for i in range(16, 0, -1):
            rr = int(r * i / 16)
            a = int(alpha * (i / 16) ** 1.35)
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(*col, a))
    img = Image.alpha_composite(img.convert("RGBA"), layer)
    return ImageEnhance.Color(img.filter(ImageFilter.GaussianBlur(120)).convert("RGB")).enhance(1.15)


def cover_crop(im, tw, th):
    im = im.convert("RGB")
    sw, sh = im.size
    scale = max(tw / sw, th / sh)
    nw, nh = int(sw * scale + 0.5), int(sh * scale + 0.5)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left, top = (nw - tw) // 2, (nh - th) // 2
    return im.crop((left, top, left + tw, top + th))


def tile(shot_path, out_path):
    bg = atmosphere(*CANVAS, STOPS).convert("RGBA")
    shot = cover_crop(Image.open(shot_path), CARD[0] - INSET * 2, CARD[1] - INSET * 2)
    cx = (CANVAS[0] - CARD[0]) // 2
    cy = (CANVAS[1] - CARD[1]) // 2
    sh = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        (cx, cy + 14, cx + CARD[0], cy + 14 + CARD[1]), radius=RADIUS, fill=(12, 10, 9, 72)
    )
    bg = Image.alpha_composite(bg, sh.filter(ImageFilter.GaussianBlur(34)))
    card = rounded(Image.new("RGBA", CARD, (255, 255, 255, 255)), RADIUS)
    card.paste(rounded(shot, 16), (INSET, INSET), rounded(shot, 16))
    bg.paste(card, (cx, cy), card)
    bg.convert("RGB").save(out_path, "JPEG", quality=92, optimize=True)
    print("wrote", out_path.name)


keep = {name for _, name in STORY}
for old in OUT.glob("*.jpg"):
    if old.name not in keep:
        old.unlink()
for src, name in STORY:
    tile(SRC / src, OUT / name)
