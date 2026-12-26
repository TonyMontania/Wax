"""Generates the Wax icons from one drawing: the wax drop.

A drop of green wax with a record's grooves pressed in and a dark centre hole. The small sizes
(32 px and less, the taskbar and tabs) get a simpler drawing, one thicker groove, so they stay
clear instead of turning into a green blur.

Writes: icons/icon.png (512), icons/32x32.png, icons/128x128.png, icons/128x128@2x.png (256),
icons/icon.ico (16-256) and icons/icon.icns (16-1024).
Usage:  python dev/make_icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
S = 2048                         # working canvas (supersampling)
GREEN = (29, 185, 84, 255)       # #1DB954, Wax's green
DEEP = (14, 110, 51, 255)        # the pressed grooves
HOLE = (18, 18, 18, 255)


def cubic(p0, p1, p2, p3, n=200):
    return [
        (
            (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t * t * p2[0] + t ** 3 * p3[0],
            (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t * t * p2[1] + t ** 3 * p3[1],
        )
        for t in (i / n for i in range(n + 1))
    ]


def drop_outline():
    """The drop in a 100×100 box: point at the top, round bottom (the same path as the SVG)."""
    import math
    left = cubic((50, 4), (50, 4), (16, 42), (16, 63))
    # bottom half-circle from (16,63) to (84,63), centre (50,63), radius 34, through the bottom
    arc = [(50 - 34 * math.cos(a), 63 + 34 * math.sin(a)) for a in (math.pi * i / 200 for i in range(201))]
    right = cubic((84, 63), (84, 42), (50, 4), (50, 4))
    return left + arc + right


def draw(small):
    k = S / 100
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon([(x * k, y * k) for x, y in drop_outline()], fill=GREEN)

    def ring(r, w):
        d.ellipse(((50 - r) * k, (63 - r) * k, (50 + r) * k, (63 + r) * k), outline=DEEP, width=round(w * k))

    def dot(r, color):
        d.ellipse(((50 - r) * k, (63 - r) * k, (50 + r) * k, (63 + r) * k), fill=color)

    if small:
        ring(19, 5.5)
        dot(7, HOLE)
    else:
        ring(23 + 1.1, 2.2)
        ring(15.5 + 1.1, 2.2)
        dot(5, HOLE)
    return img


def sized(img, px):
    return img.resize((px, px), Image.LANCZOS)


def main():
    big, small = draw(False), draw(True)
    pick = lambda px: small if px <= 32 else big
    sized(big, 512).save(OUT / "icon.png")
    sized(small, 32).save(OUT / "32x32.png")
    sized(big, 128).save(OUT / "128x128.png")
    sized(big, 256).save(OUT / "128x128@2x.png")
    # Windows: every size the shell asks for, the small ones from the simple drawing
    ico_sizes = [16, 24, 32, 48, 64, 128, 256]
    base = sized(big, 256)
    base.save(OUT / "icon.ico", sizes=[(s, s) for s in ico_sizes], append_images=[sized(pick(s), s) for s in ico_sizes])
    # macOS
    sized(big, 1024).save(OUT / "icon.icns", append_images=[sized(pick(s), s) for s in (16, 32, 64, 128, 256, 512)])
    # A sheet to look at (in target/, outside the repo)
    sheet = Image.new("RGBA", (16 + 512 + 16 + 128 + 16 + 64 + 16 + 32 + 16 + 16 + 16, 544), (18, 18, 18, 255))
    x = 16
    for px in (512, 128, 64, 32, 16):
        im = sized(pick(px), px)
        sheet.alpha_composite(im, (x, (544 - px) // 2))
        x += px + 16
    preview = Path(__file__).resolve().parent.parent / "target" / "icon_preview.png"
    preview.parent.mkdir(exist_ok=True)
    sheet.save(preview)
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
