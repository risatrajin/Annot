#!/usr/bin/env python3
"""Frame design/Crome website captures for the GitHub README."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design/Crome"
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
    for cx, cy, scale, col, alpha in [
        (-0.1, -0.2, 1.1, stops[1], 210),
        (0.5, -0.1, 1.05, stops[2], 190),
        (-0.15, 0.5, 1.2, stops[3], 180),
        (0.55, 0.45, 1.2, stops[4], 200),
        (0.25, 0.2, 0.75, stops[2], 130),
    ]:
        r = int(min(w, h) * scale)
        x, y = int(cx * w), int(cy * h)
        for i in range(18, 0, -1):
            rr = int(r * i / 18)
            a = int(alpha * (i / 18) ** 1.4)
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(*col, a))
    img = Image.alpha_composite(img.convert("RGBA"), layer)
    img = img.filter(ImageFilter.GaussianBlur(130)).convert("RGB")
    return ImageEnhance.Color(img).enhance(1.2)


def frame_one(shot_path, out_path, canvas, stops, radius=28):
    bg = atmosphere(*canvas, stops).convert("RGBA")
    shot = Image.open(shot_path).convert("RGB")
    max_w, max_h = canvas[0] - 120, canvas[1] - 120
    shot.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
    cw, ch = shot.width + 40, shot.height + 40
    sh = Image.new("RGBA", canvas, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    cx, cy = (canvas[0] - cw) // 2, (canvas[1] - ch) // 2
    sd.rounded_rectangle((cx, cy + 16, cx + cw, cy + 16 + ch), radius=radius, fill=(12, 10, 9, 75))
    sh = sh.filter(ImageFilter.GaussianBlur(38))
    bg = Image.alpha_composite(bg, sh)
    card = rounded(Image.new("RGBA", (cw, ch), (255, 255, 255, 255)), radius)
    card.paste(rounded(shot, 18), (20, 20), rounded(shot, 18))
    bg.paste(card, (cx, cy), card)
    bg.convert("RGB").save(out_path, "JPEG", quality=92, optimize=True)
    print("wrote", out_path.name)


pals = {
    1: [(40, 30, 35), (180, 120, 110), (90, 70, 80), (220, 180, 160), (60, 50, 55)],
    2: [(20, 20, 22), (50, 70, 55), (30, 35, 40), (80, 90, 70), (25, 28, 30)],
    3: [(245, 245, 245), (220, 200, 190), (200, 210, 220), (230, 220, 210), (210, 205, 215)],
    4: [(35, 28, 32), (160, 110, 100), (80, 60, 70), (200, 160, 140), (50, 40, 48)],
    5: [(248, 248, 248), (230, 225, 220), (200, 210, 220), (240, 230, 220), (210, 205, 215)],
}

for i in range(1, 6):
    frame_one(SRC / f"{i}.png", OUT / f"site-{i}.jpg", (1680, 1120), pals[i])

w, h = 2100, 1120
bg = atmosphere(w, h, pals[1]).convert("RGBA")
sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
sd = ImageDraw.Draw(sh)
cards = []
for name in ["1.png", "2.png"]:
    shot = Image.open(SRC / name).convert("RGB")
    shot.thumbnail((920, 920), Image.Resampling.LANCZOS)
    cw, ch = shot.width + 36, shot.height + 36
    card = rounded(Image.new("RGBA", (cw, ch), (255, 255, 255, 255)), 26)
    card.paste(rounded(shot, 14), (18, 18), rounded(shot, 14))
    cards.append(card)
gap = 44
total = cards[0].width + cards[1].width + gap
x0 = (w - total) // 2
ymax = max(c.height for c in cards)
y0 = (h - ymax) // 2
for i, card in enumerate(cards):
    x = x0 if i == 0 else x0 + cards[0].width + gap
    y = y0 + (ymax - card.height) // 2
    sd.rounded_rectangle((x, y + 14, x + card.width, y + 14 + card.height), radius=26, fill=(12, 10, 9, 70))
sh = sh.filter(ImageFilter.GaussianBlur(36))
bg = Image.alpha_composite(bg, sh)
for i, card in enumerate(cards):
    x = x0 if i == 0 else x0 + cards[0].width + gap
    y = y0 + (ymax - card.height) // 2
    bg.paste(card, (x, y), card)
bg.convert("RGB").save(OUT / "hero-duo.jpg", "JPEG", quality=92, optimize=True)
print("wrote hero-duo.jpg")
