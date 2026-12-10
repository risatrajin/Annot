#!/usr/bin/env python3
"""Apple-quiet README tiles with caption baked under each screen (aligned)."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design/Crome"
OUT = ROOT / "preview/readme"
OUT.mkdir(parents=True, exist_ok=True)

CANVAS = (1400, 980)
SHOT = (1280, 800)
RADIUS = 20
BG = (245, 245, 247)
CAPTION_Y = 900

STORY = [
    ("1.png", "01-note-v2.jpg", "Click anything. Leave a note."),
    ("2.png", "02-phones-v2.jpg", "Catch what breaks on small screens."),
    ("4.png", "03-list-v2.jpg", "Every note, beside the page."),
    ("5.png", "04-pdf-v2.jpg", "Hand the whole review over as one PDF."),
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


def soft_shadow(size, radius, offset=(0, 14), blur=28, alpha=48):
    w, h = size
    layer = Image.new("RGBA", (w + blur * 4, h + blur * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ox, oy = blur * 2 + offset[0], blur * 2 + offset[1]
    d.rounded_rectangle((ox, oy, ox + w, oy + h), radius=radius, fill=(0, 0, 0, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    core = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(core).rounded_rectangle((ox, oy + 2, ox + w, oy + h + 2), radius=radius, fill=(0, 0, 0, 22))
    core = core.filter(ImageFilter.GaussianBlur(12))
    return Image.alpha_composite(layer, core), blur * 2


try:
    FONT = ImageFont.truetype("/System/Library/Fonts/Supplemental/Helvetica.ttc", 32)
except Exception:
    FONT = ImageFont.load_default()


def tile(src, name, caption):
    canvas = Image.new("RGB", CANVAS, BG).convert("RGBA")
    window = rounded(cover_crop(Image.open(SRC / src), *SHOT), RADIUS)
    shadow, pad = soft_shadow(SHOT, RADIUS)
    cx = (CANVAS[0] - SHOT[0]) // 2
    cy = 36
    canvas.paste(shadow, (cx - pad, cy - pad), shadow)
    canvas.paste(window, (cx, cy), window)
    draw = ImageDraw.Draw(canvas)
    bbox = draw.textbbox((0, 0), caption, font=FONT)
    tw = bbox[2] - bbox[0]
    draw.text(((CANVAS[0] - tw) // 2, CAPTION_Y), caption, fill=(110, 110, 115), font=FONT)
    canvas.convert("RGB").save(OUT / name, "JPEG", quality=92, optimize=True)
    print("wrote", name)


keep = {n for _, n, _ in STORY}
for old in OUT.glob("*.jpg"):
    if old.name not in keep:
        old.unlink()
for src, name, caption in STORY:
    tile(src, name, caption)
