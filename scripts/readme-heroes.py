#!/usr/bin/env python3
"""Real Annot screens on a soft blurred card — for the GitHub README."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "preview/screens"
OUT = ROOT / "preview/readme"
OUT.mkdir(parents=True, exist_ok=True)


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
    placements = [
        (-0.1, -0.2, 1.1, stops[1], 200),
        (0.45, -0.15, 1.0, stops[2], 180),
        (-0.2, 0.45, 1.2, stops[3], 170),
        (0.5, 0.4, 1.15, stops[4], 190),
        (0.2, 0.15, 0.7, stops[2], 120),
    ]
    for cx, cy, scale, col, alpha in placements:
        r = int(min(w, h) * scale)
        x, y = int(cx * w), int(cy * h)
        for i in range(18, 0, -1):
            rr = int(r * i / 18)
            a = int(alpha * (i / 18) ** 1.4)
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(*col, a))
    img = Image.alpha_composite(img.convert("RGBA"), layer)
    img = img.filter(ImageFilter.GaussianBlur(120)).convert("RGB")
    img = ImageEnhance.Color(img).enhance(1.15)
    img = ImageEnhance.Brightness(img).enhance(1.04)
    return img


def frame_one(shot_path, out_path, canvas, stops, pad=64, radius=32):
    bg = atmosphere(*canvas, stops).convert("RGBA")
    shot = Image.open(shot_path).convert("RGB")
    max_w = canvas[0] - pad * 2 - 56
    max_h = canvas[1] - pad * 2 - 56
    shot.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
    cw, ch = shot.width + 48, shot.height + 48
    sh = Image.new("RGBA", canvas, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    cx = (canvas[0] - cw) // 2
    cy = (canvas[1] - ch) // 2
    sd.rounded_rectangle((cx, cy + 18, cx + cw, cy + 18 + ch), radius=radius, fill=(12, 10, 9, 70))
    sh = sh.filter(ImageFilter.GaussianBlur(36))
    bg = Image.alpha_composite(bg, sh)
    card = rounded(Image.new("RGBA", (cw, ch), (255, 255, 255, 255)), radius)
    card.paste(rounded(shot, 18), (24, 24), rounded(shot, 18))
    bg.paste(card, (cx, cy), card)
    bg.convert("RGB").save(out_path, "JPEG", quality=90, optimize=True)
    print("wrote", out_path.name)


palettes = {
    "hover": [(250, 248, 246), (255, 200, 170), (186, 230, 253), (167, 243, 208), (233, 213, 255)],
    "panel": [(248, 250, 252), (254, 202, 202), (191, 219, 254), (253, 230, 138), (216, 180, 254)],
    "composer": [(252, 250, 248), (253, 224, 171), (167, 243, 208), (196, 181, 253), (254, 215, 170)],
    "report": [(250, 250, 249), (186, 230, 253), (254, 215, 170), (187, 247, 208), (221, 214, 254)],
}

frame_one(SRC / "01-hover.jpg", OUT / "hero-hover.jpg", (1600, 1100), palettes["hover"])
frame_one(SRC / "03-panel.jpg", OUT / "hero-panel.jpg", (1600, 1100), palettes["panel"])
frame_one(SRC / "02-composer.jpg", OUT / "hero-composer.jpg", (1600, 1100), palettes["composer"])
frame_one(SRC / "07-report.jpg", OUT / "hero-report.jpg", (1600, 1100), palettes["report"])

w, h = 2000, 1120
bg = atmosphere(w, h, palettes["hover"]).convert("RGBA")
sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
sd = ImageDraw.Draw(sh)
cards = []
for src in ["01-hover.jpg", "03-panel.jpg"]:
    shot = Image.open(SRC / src).convert("RGB")
    shot.thumbnail((880, 880), Image.Resampling.LANCZOS)
    cw, ch = shot.width + 44, shot.height + 44
    card = rounded(Image.new("RGBA", (cw, ch), (255, 255, 255, 255)), 28)
    card.paste(rounded(shot, 16), (22, 22), rounded(shot, 16))
    cards.append(card)
gap = 52
total = cards[0].width + cards[1].width + gap
x0 = (w - total) // 2
ymax = max(c.height for c in cards)
y0 = (h - ymax) // 2
for i, card in enumerate(cards):
    x = x0 if i == 0 else x0 + cards[0].width + gap
    y = y0 + (ymax - card.height) // 2
    sd.rounded_rectangle((x, y + 16, x + card.width, y + 16 + card.height), radius=28, fill=(12, 10, 9, 65))
sh = sh.filter(ImageFilter.GaussianBlur(34))
bg = Image.alpha_composite(bg, sh)
for i, card in enumerate(cards):
    x = x0 if i == 0 else x0 + cards[0].width + gap
    y = y0 + (ymax - card.height) // 2
    bg.paste(card, (x, y), card)
bg.convert("RGB").save(OUT / "hero-duo.jpg", "JPEG", quality=90, optimize=True)
print("wrote hero-duo.jpg")
