#!/usr/bin/env python3
"""Generate the PWA icons for 旺福接魚 (Wang Fu Fish Game).

Draws 旺福 — a plump grey seal with whiskers and a cream belly — with
Pillow and writes the three PNG icons referenced by manifest.webmanifest:

    icons/icon-192.png
    icons/icon-512.png
    icons/icon-maskable-512.png

The icons are generated instead of committed as binaries so the project
can be pushed to GitHub as plain text; the GitHub Actions workflow in
.github/workflows/generate-icons.yml runs this script after each push
and commits the resulting PNGs back to the repository.

Usage:
    python3 tools/generate_icons.py

Requires Pillow (pip install Pillow).
"""

from pathlib import Path

from PIL import Image, ImageDraw

# Palette (matches manifest.webmanifest theme/background colors)
SKY_TOP = (191, 232, 245)      # #bfe8f5
SKY_BOTTOM = (135, 206, 235)
WATER = (27, 127, 158)         # #1b7f9e
WATER_DARK = (20, 102, 128)
SEAL_GREY = (154, 168, 179)
SEAL_DARK = (110, 127, 140)
SEAL_SPOT = (128, 144, 156)
CREAM = (250, 240, 220)
NOSE = (35, 45, 55)
EYE = (30, 38, 46)
BLUSH = (242, 168, 178)
WHISKER = (255, 255, 255)
SUN = (255, 209, 46)
FISH = (110, 195, 215)
FISH_DARK = (27, 127, 158)

# Draw on a large canvas and downscale for smooth edges.
CANVAS = 2048


def draw_icon(maskable: bool = False) -> Image.Image:
    """Draw one square icon. Maskable icons keep the seal inside the
    central safe zone so platform masks (circle, squircle, ...) do not
    crop it."""
    img = Image.new("RGB", (CANVAS, CANVAS), SKY_TOP)
    d = ImageDraw.Draw(img, "RGBA")

    # Sky gradient
    for y in range(CANVAS):
        t = y / CANVAS
        color = tuple(
            round(SKY_TOP[i] + (SKY_BOTTOM[i] - SKY_TOP[i]) * t) for i in range(3)
        )
        d.line([(0, y), (CANVAS, y)], fill=color)

    # Content transform: unit space is 0..1000 in both axes.
    # Regular icons fill the frame; maskable icons shrink into the
    # central ~76% so nothing important is masked away.
    scale = (CANVAS / 1000) * (0.76 if maskable else 0.98)
    offset = (CANVAS - 1000 * scale) / 2

    def x(v: float) -> float:
        return offset + v * scale

    def y(v: float) -> float:
        return offset + v * scale

    def ellipse(cx, cy, rx, ry, fill):
        d.ellipse([x(cx - rx), y(cy - ry), x(cx + rx), y(cy + ry)], fill=fill)

    def line(points, fill, width):
        d.line([(x(px), y(py)) for px, py in points], fill=fill,
               width=max(1, round(width * scale)))

    # Sun (top right)
    ellipse(835, 150, 85, 85, SUN)

    # Little fish (top left)
    ellipse(150, 205, 78, 45, FISH)
    d.polygon([(x(78), y(205)), (x(28), y(160)), (x(28), y(250))], fill=FISH_DARK)
    ellipse(185, 195, 10, 10, EYE)

    # Water along the bottom, with a soft wave edge
    water_top = 860
    d.rectangle([0, y(water_top), CANVAS, CANVAS], fill=WATER)
    for cx in range(-50, 1100, 100):
        ellipse(cx, water_top, 55, 16, WATER)
    line([(0, water_top + 42), (1000, water_top + 42)], WATER_DARK, 5)

    # Feet (behind body, resting on the water)
    ellipse(255, 885, 105, 42, SEAL_DARK)
    ellipse(745, 885, 105, 42, SEAL_DARK)

    # Plump body
    ellipse(500, 620, 300, 300, SEAL_GREY)

    # Spots
    ellipse(320, 500, 34, 24, SEAL_SPOT)
    ellipse(690, 540, 28, 20, SEAL_SPOT)
    ellipse(275, 660, 22, 30, SEAL_SPOT)

    # Cream belly
    ellipse(500, 675, 185, 215, CREAM)

    # Flippers
    ellipse(215, 665, 58, 130, SEAL_DARK)
    ellipse(785, 665, 58, 130, SEAL_DARK)

    # Head
    ellipse(500, 285, 195, 180, SEAL_GREY)

    # Blush
    ellipse(385, 345, 42, 22, BLUSH + (170,))
    ellipse(615, 345, 42, 22, BLUSH + (170,))

    # Cream muzzle
    ellipse(500, 360, 105, 78, CREAM)

    # Nose and mouth
    ellipse(500, 330, 34, 24, NOSE)
    d.arc([x(462), y(338), x(500), y(378)], start=20, end=150,
          fill=NOSE, width=max(2, round(6 * scale)))
    d.arc([x(500), y(338), x(538), y(378)], start=30, end=160,
          fill=NOSE, width=max(2, round(6 * scale)))

    # Eyes with highlights
    for cx in (425, 575):
        ellipse(cx, 265, 24, 28, EYE)
        ellipse(cx + 8, 254, 8, 8, (255, 255, 255))

    # Whiskers
    for side in (-1, 1):
        for dy, tilt in ((-28, -14), (0, 0), (28, 16)):
            start = (500 + side * 55, 345 + dy)
            end = (500 + side * 245, 345 + dy + tilt)
            line([start, end], WHISKER, 6)

    return img


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    icons_dir = root / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]
    for name, size, maskable in targets:
        icon = draw_icon(maskable=maskable).resize((size, size), Image.LANCZOS)
        path = icons_dir / name
        icon.save(path, format="PNG", optimize=True)
        print(f"wrote {path} ({size}x{size}, {path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
