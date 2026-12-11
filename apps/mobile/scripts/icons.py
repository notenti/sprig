"""Makes the app's icons from the 1024 px master, apps/mobile/assets/source/icon.png.

    python3 apps/mobile/scripts/icons.py   # needs Pillow

The icon is the sprig on a cream radial gradient. Android's adaptive icon wants the two apart: the
gradient is redrawn as the background layer and the sprig is lifted onto transparency.
"""
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "apps/mobile/assets/source/icon.png"
OUT = ROOT / "apps/mobile/assets"

CENTER = (244, 239, 224)  # the gradient at the middle
CORNER = (238, 231, 212)  # and at the corners
ANDROID_SCALE = 1.3  # the sprig on Android's adaptive icon, relative to its size on iPhone


def gradient(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size))
    px = img.load()
    half = size / 2
    for y in range(size):
        for x in range(size):
            t = min(1.0, (((x - half) ** 2 + (y - half) ** 2) ** 0.5) / (half * 2**0.5))
            px[x, y] = tuple(round(c + (k - c) * t) for c, k in zip(CENTER, CORNER))
    return img


def lift(src: Image.Image) -> Image.Image:
    """The sprig alone, on transparency."""
    size = src.width
    bg = gradient(size).load()
    sp = src.load()
    # How much of each pixel is sprig. The sprig is saturated (greens, reds) or, for the stem, much
    # darker than the cream; the icon's soft shadow behind it is neither, so it goes with the cream.
    alpha = Image.new("L", (size, size))
    al = alpha.load()
    for y in range(size):
        for x in range(size):
            p, b = sp[x, y], bg[x, y]
            saturated = (max(p) - min(p) - 38) / 24
            dark = (sum(b) - sum(p) - 110) / 60
            al[x, y] = round(255 * max(0.0, min(1.0, max(saturated, dark))))
    # Close thin gaps inside the sprig (the pale leaf veins) so they keep their own colour.
    alpha = alpha.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    al = alpha.load()
    out = Image.new("RGBA", (size, size))
    px = out.load()
    for y in range(size):
        for x in range(size):
            a = al[x, y] / 255
            if a == 0:
                continue
            p, b = sp[x, y], bg[x, y]
            # Un-mix the cream from the edge pixels so no halo is left on a dark home screen.
            rgb = tuple(max(0, min(255, round((i - (1 - a) * j) / a))) for i, j in zip(p, b))
            px[x, y] = (*rgb, al[x, y])
    return out


def centered(layer: Image.Image, canvas: int, inner: int) -> Image.Image:
    """`layer` scaled to `inner` px, centred on a transparent `canvas` px square."""
    out = Image.new("RGBA", (canvas, canvas))
    small = layer.resize((inner, inner), Image.LANCZOS)
    out.paste(small, ((canvas - inner) // 2,) * 2, small)
    return out


def main():
    src = Image.open(SOURCE).convert("RGB")
    sprig = lift(src)
    src.save(OUT / "icon.png")
    src.resize((48, 48), Image.LANCZOS).save(OUT / "favicon.png")
    # Adaptive icons: 108 dp layers, of which the middle 72 dp show, usually cut to a circle. Mapping
    # the whole iOS icon onto those 72 dp left the sprig small inside the circle, so it is scaled up
    # until its farthest leaf reaches about 32 of the 33 dp safe-zone radius.
    gradient(512).save(OUT / "android-icon-background.png")
    centered(sprig, 512, round(512 * 72 / 108 * ANDROID_SCALE)).save(OUT / "android-icon-foreground.png")
    mono = centered(sprig, 432, round(432 * 72 / 108 * ANDROID_SCALE))
    white = Image.new("RGBA", mono.size, (255, 255, 255, 255))
    white.putalpha(mono.getchannel("A"))
    white.save(OUT / "android-icon-monochrome.png")
    sprig.save(OUT / "splash-icon.png")


if __name__ == "__main__":
    main()
