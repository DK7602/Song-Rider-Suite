"""Draws the widget's 24k gold frame (a nine-patch, so it fits any widget size) and the suite's long-press
shortcut icons, in the 24k gold of the suite's Track Master button.

    python3 android-widget/tools/make-extras.py
"""
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RES = os.path.join(HERE, '..', 'app', 'res')

# The Track Master button's gold (index.html / song-rider/index.html .track-master-gold-btn).
GOLD = [(0, '#7a5000'), (.11, '#c98700'), (.24, '#f3bd24'), (.35, '#fff3a1'), (.48, '#e8a914'), (.61, '#9f6500'),
        (.76, '#f8ce45'), (.86, '#fff0a0'), (1, '#a66c00')]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def ramp(stops, t):
    t = min(1, max(0, t))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if t <= b:
            f = 0 if b == a else (t - a) / (b - a)
            x, y = rgb(ca), rgb(cb)
            return tuple(round(x[i] + (y[i] - x[i]) * f) for i in range(3))
    return rgb(stops[-1][1])


# Across the frame, outside edge to inside edge: a moulded gold bevel with a bright crest.
FRAME = [(0, '#6a4300'), (.16, '#c98700'), (.34, '#fff3a1'), (.5, '#f3bd24'), (.68, '#b27400'), (.84, '#f8ce45'), (1, '#8a5a00')]


def rounded_ring_distance(x, y, w, h, r):
    """Distance from the outside edge of a rounded rectangle, inward (negative outside)."""
    cx = min(max(x, r), w - r)
    cy = min(max(y, r), h - r)
    if (x < r or x > w - r) and (y < r or y > h - r):
        return r - math.hypot(x - cx, y - cy)
    return min(x, y, w - x, h - y)


def frame(density, radius_dp=22, thick_dp=4.0):
    s = 4  # supersampling
    r = radius_dp * density * s
    t = thick_dp * density * s
    size = int(2 * r + 8 * s)
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    px = img.load()
    for y in range(size):
        for x in range(size):
            d = rounded_ring_distance(x + .5, y + .5, size, size, r)
            if 0 <= d <= t:
                c = ramp(FRAME, d / t)
                px[x, y] = c + (255,)
            elif t < d <= t + s * density * 0.9:  # a thin dark line inside, so the gold stands off the art
                px[x, y] = (20, 12, 0, 150)
    img = img.resize((size // s, size // s), Image.LANCZOS)
    w, h = img.size
    # Nine-patch: a 1 px border; black marks the stretchable middle (top and left) and the content (bottom/right).
    nine = Image.new('RGBA', (w + 2, h + 2), (0, 0, 0, 0))
    nine.paste(img, (1, 1))
    d = ImageDraw.Draw(nine)
    lo, hi = int(radius_dp * density) + 2, w - int(radius_dp * density) - 2
    d.line([(lo + 1, 0), (hi + 1, 0)], fill=(0, 0, 0, 255))
    d.line([(0, lo + 1), (0, hi + 1)], fill=(0, 0, 0, 255))
    return nine


def gold_disc(size, inset):
    """A 24k gold disc (diagonal Track Master gradient) on a transparent square."""
    s = 4
    big = size * s
    g = Image.new('RGB', (big, big))
    gp = g.load()
    ang = math.radians(120)
    dx, dy = math.sin(ang), -math.cos(ang)
    for y in range(big):
        for x in range(big):
            p = ((x - big / 2) * dx + (y - big / 2) * dy) / (big * .72) + .5
            gp[x, y] = ramp(GOLD, p)
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).ellipse([inset * s, inset * s, big - inset * s, big - inset * s], fill=255)
    out = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    out.paste(g, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def shortcut_icon(kind, size=192):
    """Long-press shortcut icons for the installed suite: dark tile, gold ring, the module's gold icon."""
    bg = Image.new('RGBA', (size, size), (11, 12, 14, 255))
    ring = gold_disc(size, size * .14)
    hole = Image.new('L', (size, size), 0)
    ImageDraw.Draw(hole).ellipse([size * .19, size * .19, size * .81, size * .81], fill=255)
    bg.alpha_composite(ring)
    inner = Image.new('RGBA', (size, size), (11, 12, 14, 255))
    bg.paste(inner, (0, 0), hole)
    if kind == 'record':
        d = ImageDraw.Draw(bg)
        d.ellipse([size * .33, size * .33, size * .67, size * .67], fill=(214, 40, 40, 255))
    elif kind in ('crp', 'bd', 'srp'):
        name = {'crp': 'icon-chord-rider-pro-256.png', 'bd': 'icon-baby-daw-256.png', 'srp': 'icon-song-rider-pro-256.png'}[kind]
        icon = Image.open(os.path.join(ROOT, 'assets', 'brand', name)).convert('RGBA')
        box = int(size * .46)
        icon.thumbnail((box, box), Image.LANCZOS)
        bg.alpha_composite(icon, ((size - icon.width) // 2, (size - icon.height) // 2))
    else:
        font = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', int(size * .2))
        text = {'tm': 'TM', 'sr': 'SR'}[kind]
        d = ImageDraw.Draw(bg)
        w = d.textlength(text, font=font)
        d.text(((size - w) / 2, size * .38), text, font=font, fill=(240, 200, 80, 255))
    return bg


if __name__ == '__main__':
    for folder, dens in (('drawable-xxhdpi', 3), ('drawable-xhdpi', 2), ('drawable-hdpi', 1.5)):
        os.makedirs(os.path.join(RES, folder), exist_ok=True)
        frame(dens).save(os.path.join(RES, folder, 'widget_frame.9.png'))
    out = os.path.join(ROOT, 'assets', 'brand')
    for kind in ('record', 'crp', 'bd', 'srp', 'tm', 'sr'):
        shortcut_icon(kind).save(os.path.join(out, f'shortcut-{kind}-192.png'), optimize=True)
    print('frame and shortcut icons written')
