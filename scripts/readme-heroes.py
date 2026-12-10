#!/usr/bin/env python3
"""Apple-quiet README tiles + one borderless 2×2 gallery. No matte, no stroke."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design/Crome"
OUT = ROOT / "preview/readme"
OUT.mkdir(parents=True, exist_ok=True)

CANVAS_TILE = (1600, 1080)
SHOT = (1320, 825)
RADIUS = 22
BG = (245, 245, 247)
GAP, MARGIN, CAPTION_H = 48, 56, 56

STORY = [
    ("1.png", "01-note.jpg", "Click anything. Leave a note."),
    ("2.png", "02-phones.jpg", "Catch what breaks on small screens."),
    ("4.png", "03-list.jpg", "Every note, beside the page."),
    ("5.png", "04-pdf.jpg", "Hand the whole review over as one PDF."),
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


def soft_shadow(size, radius, offset=(0, 16), blur=36, alpha=50):
    w, h = size
    layer = Image.new("RGBA", (w + blur * 4, h + blur * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ox, oy = blur * 2 + offset[0], blur * 2 + offset[1]
    d.rounded_rectangle((ox, oy, ox + w, oy + h), radius=radius, fill=(0, 0, 0, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    core = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(core).rounded_rectangle((ox, oy + 3, ox + w, oy + h + 3), radius=radius, fill=(0, 0, 0, 24))
    core = core.filter(ImageFilter.GaussianBlur(14))
    return Image.alpha_composite(layer, core), blur * 2


def make_tile(src):
    canvas = Image.new("RGB", CANVAS_TILE, BG).convert("RGBA")
    window = rounded(cover_crop(Image.open(SRC / src), *SHOT), RADIUS)
    shadow, pad = soft_shadow(SHOT, RADIUS)
    cx = (CANVAS_TILE[0] - SHOT[0]) // 2
    cy = (CANVAS_TILE[1] - SHOT[1]) // 2 - 4
    canvas.paste(shadow, (cx - pad, cy - pad), shadow)
    canvas.paste(window, (cx, cy), window)
    return canvas.convert("RGB")


tiles = []
for src, name, _ in STORY:
    t = make_tile(src)
    t.save(OUT / name, "JPEG", quality=93, optimize=True)
    tiles.append(t)
    print("wrote", name)

cell_w, cell_h = CANVAS_TILE
gw = MARGIN * 2 + cell_w * 2 + GAP
gh = MARGIN * 2 + (cell_h + CAPTION_H) * 2 + GAP
gallery = Image.new("RGB", (gw, gh), BG)
draw = ImageDraw.Draw(gallery)
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Helvetica.ttc", 28)
except Exception:
    font = ImageFont.load_default()

positions = [
    (MARGIN, MARGIN),
    (MARGIN + cell_w + GAP, MARGIN),
    (MARGIN, MARGIN + cell_h + CAPTION_H + GAP),
    (MARGIN + cell_w + GAP, MARGIN + cell_h + CAPTION_H + GAP),
]
for (x, y), tile, (_, _, caption) in zip(positions, tiles, STORY):
    gallery.paste(tile, (x, y))
    bbox = draw.textbbox((0, 0), caption, font=font)
    tw = bbox[2] - bbox[0]
    draw.text((x + (cell_w - tw) // 2, y + cell_h + 16), caption, fill=(110, 110, 115), font=font)

gallery.save(OUT / "gallery.jpg", "JPEG", quality=92, optimize=True)
print("wrote gallery.jpg", gallery.size)
