#!/usr/bin/env python3
"""
Procedural background plates for GAMEZ (1600x900 JPG).

Rich dark cinematic scenes built only with Pillow: layered silhouettes,
soft glows, particles, bokeh and themed shapes. Every scene is busier at
the edges and calmer/darker in the centre (see finish()) so gameplay UI
stays readable on top.

Usage:  python3 tools/make-backgrounds.py
Output: public/images/games/*-bg.jpg   (quality ~82, each < 350 KB)
Deterministic: every scene uses its own fixed seed.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1600, 900
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       "..", "public", "images", "games")
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def font(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)


# ---------------------------------------------------------------- helpers
def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(stops):
    """Vertical gradient. stops = [(pos0..1, (r,g,b)), ...]"""
    strip = Image.new("RGB", (1, H))
    px = strip.load()
    for y in range(H):
        t = y / (H - 1)
        for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
            if p0 <= t <= p1:
                px[0, y] = lerp(c0, c1, (t - p0) / max(p1 - p0, 1e-6))
                break
        else:
            px[0, y] = stops[-1][1]
    return strip.resize((W, H))


def blend(base, overlay, blur=0):
    if blur:
        overlay = overlay.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(base.convert("RGBA"), overlay).convert("RGB")


def glow(img, cx, cy, rx, ry, color, alpha=110, blur=70):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ov).ellipse([cx - rx, cy - ry, cx + rx, cy + ry],
                               fill=color + (alpha,))
    return blend(img, ov, blur)


def beams(img, polys, color=(255, 240, 200), alpha=42, blur=26):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for p in polys:
        d.polygon(p, fill=color + (alpha,))
    return blend(img, ov, blur)


def in_centre(x, y, rx=430, ry=250):
    return ((x - W / 2) / rx) ** 2 + ((y - H / 2) / ry) ** 2 < 1.0


def particles(img, rng, colors, count=140, rmax=3.2, alpha=200,
              avoid_centre=True, y_range=(0, H)):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    placed = 0
    tries = 0
    while placed < count and tries < count * 12:
        tries += 1
        x, y = rng.uniform(0, W), rng.uniform(*y_range)
        if avoid_centre and in_centre(x, y):
            continue
        r = rng.uniform(0.7, rmax)
        c = rng.choice(colors)
        a = int(alpha * rng.uniform(0.35, 1.0))
        d.ellipse([x - r, y - r, x + r, y + r], fill=c + (a,))
        if rng.random() < 0.08:  # sparkle cross
            s = r * 4
            d.line([x - s, y, x + s, y], fill=c + (a // 2,), width=1)
            d.line([x, y - s, x, y + s], fill=c + (a // 2,), width=1)
        placed += 1
    img = blend(img, ov, 1)
    return img


def bokeh(img, rng, colors, count=26, alpha=46):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(count):
        x = rng.choice([rng.uniform(-60, 420), rng.uniform(1180, W + 60),
                        rng.uniform(0, W)])
        y = rng.uniform(-40, H + 40) if x < 420 or x > 1180 \
            else rng.choice([rng.uniform(-40, 170), rng.uniform(730, H + 40)])
        r = rng.uniform(14, 64)
        c = rng.choice(colors)
        d.ellipse([x - r, y - r, x + r, y + r], fill=c + (alpha,),
                  outline=c + (min(alpha + 60, 255),), width=2)
    return blend(img, ov, 9)


def stars(img, rng, count=170, ymax=520):
    return particles(img, rng, [(255, 255, 255), (190, 220, 255),
                                (255, 236, 200)], count, 1.9, 210,
                     avoid_centre=False, y_range=(0, ymax))


def hills(img, rng, base_y, amp, color, alpha=255, seed_off=0):
    pts = []
    for x in range(-40, W + 41, 40):
        y = base_y + math.sin(x / 260.0 + seed_off) * amp \
            + math.sin(x / 97.0 + seed_off * 2) * amp * 0.35
        pts.append((x, y))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(ov).polygon(pts + [(W + 40, H), (-40, H)],
                               fill=color + (alpha,))
    return blend(img, ov)


def skyline(img, rng, base_y, color, hmin, hmax, win_color=None,
            win_alpha=150, x_range=(-20, W + 20)):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    x = x_range[0]
    while x < x_range[1]:
        bw = rng.randint(55, 130)
        bh = rng.randint(hmin, hmax)
        top = base_y - bh
        d.rectangle([x, top, x + bw, base_y], fill=color + (255,))
        if rng.random() < 0.4:  # rooftop block / antenna
            d.rectangle([x + bw * 0.3, top - rng.randint(10, 30),
                         x + bw * 0.62, top], fill=color + (255,))
        if rng.random() < 0.3:
            ax = x + bw / 2
            d.line([ax, top, ax, top - rng.randint(26, 60)],
                   fill=color + (255,), width=3)
            d.ellipse([ax - 3, top - 62, ax + 3, top - 56],
                      fill=(255, 70, 70, 220))
        if win_color:
            for wy in range(int(top) + 14, int(base_y) - 12, 24):
                for wx in range(int(x) + 10, int(x + bw) - 10, 20):
                    if rng.random() < 0.42:
                        d.rectangle([wx, wy, wx + 7, wy + 10],
                                    fill=win_color +
                                    (int(win_alpha * rng.uniform(.4, 1)),))
        x += bw + rng.randint(4, 26)
    return blend(img, ov)


def paste_rot(img, sprite, cx, cy, angle=0, shadow=True, shadow_alpha=150):
    if angle:
        sprite = sprite.rotate(angle, expand=True, resample=Image.BICUBIC)
    x, y = int(cx - sprite.width / 2), int(cy - sprite.height / 2)
    if shadow:
        sh = Image.new("RGBA", sprite.size, (0, 0, 0, 0))
        sh.putalpha(sprite.split()[3].point(
            lambda a: int(a * shadow_alpha / 255)))
        sh = sh.filter(ImageFilter.GaussianBlur(14))
        img.paste(sh, (x + 10, y + 18), sh)
    img.paste(sprite, (x, y), sprite)
    return img


def text_sprite(text, size, color, bold=True, pad=18):
    f = font(size, bold)
    tmp = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    box = ImageDraw.Draw(tmp).textbbox((0, 0), text, font=f)
    sp = Image.new("RGBA", (box[2] - box[0] + pad * 2,
                            box[3] - box[1] + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sp).text((pad - box[0], pad - box[1]), text,
                            font=f, fill=color)
    return sp


def neon_text(img, text, cx, cy, size, color, angle=0, alpha=255):
    sp = text_sprite(text, size, color + (alpha,))
    halo = sp.filter(ImageFilter.GaussianBlur(12))
    paste_rot(img, halo, cx, cy, angle, shadow=False)
    paste_rot(img, sp, cx, cy, angle, shadow=False)
    return img


def thick_line(d, pts, color, width):
    d.line(pts, fill=color, width=width, joint="curve")
    for x, y in (pts[0], pts[-1]):
        r = width / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=color)


def star_pts(cx, cy, r_out, r_in=None, rot=-math.pi / 2):
    r_in = r_in or r_out * 0.45
    return [(cx + (r_out if i % 2 == 0 else r_in) * math.cos(rot + i * math.pi / 5),
             cy + (r_out if i % 2 == 0 else r_in) * math.sin(rot + i * math.pi / 5))
            for i in range(10)]


def pine(d, x, base_y, h, color):
    w = h * 0.34
    d.rectangle([x - h * 0.03, base_y - h * 0.16, x + h * 0.03, base_y],
                fill=color)
    for i in range(4):
        ty = base_y - h * (0.12 + i * 0.21)
        tw = w * (1 - i * 0.2)
        d.polygon([(x - tw / 2, ty), (x + tw / 2, ty),
                   (x, ty - h * 0.34)], fill=color)


def bare_tree(d, x, y, angle, length, width, depth, color, rng):
    x2 = x + math.cos(angle) * length
    y2 = y + math.sin(angle) * length
    d.line([x, y, x2, y2], fill=color, width=max(1, int(width)))
    if depth <= 0 or length < 9:
        return
    for da in (-rng.uniform(0.25, 0.55), rng.uniform(0.25, 0.55)):
        bare_tree(d, x2, y2, angle + da, length * rng.uniform(0.68, 0.82),
                  width * 0.68, depth - 1, color, rng)


def crowd(img, rng, cx, cy, rx, ry, band, colors, count=900):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    placed = tries = 0
    while placed < count and tries < count * 20:
        tries += 1
        ang = rng.uniform(math.pi * 1.02, math.pi * 1.98)  # upper arc
        rr = rng.uniform(1 - band, 1.0)
        x = cx + math.cos(ang) * rx * rr
        y = cy + math.sin(ang) * ry * rr
        if not (0 < x < W and 0 < y < H):
            continue
        r = rng.uniform(1.6, 3.4)
        c = rng.choice(colors)
        d.ellipse([x - r, y - r, x + r, y + r],
                  fill=c + (rng.randint(90, 230),))
        placed += 1
    return blend(img, ov)


def floodlight(img, x, y, flip=1, color=(200, 235, 255)):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.line([x, y + 330, x, y], fill=(10, 14, 28, 255), width=14)
    d.line([x - 46 * flip, y + 330, x, y + 120], fill=(10, 14, 28, 255), width=7)
    d.rounded_rectangle([x - 78, y - 46, x + 78, y + 30], 12,
                        fill=(12, 18, 38, 255), outline=color + (160,), width=3)
    for r in range(2):
        for c in range(4):
            lx, ly = x - 54 + c * 36, y - 26 + r * 34
            d.ellipse([lx - 13, ly - 13, lx + 13, ly + 13],
                      fill=(255, 252, 230, 255))
    img = blend(img, ov)
    img = glow(img, x, y - 8, 150, 90, color, 120, 55)
    return img


def finish(img, seed=1, centre_alpha=118):
    """Darken/calme the centre, vignette the corners, add faint grain."""
    rng = random.Random(seed * 7919)
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).ellipse([W / 2 - 560, H / 2 - 330,
                                  W / 2 + 560, H / 2 + 330], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(150))
    mask = mask.point(lambda a: int(a * centre_alpha / 255))
    black = Image.new("RGB", (W, H), (2, 3, 10))
    img = Image.composite(black, img, mask)
    # vignette
    vig = Image.new("L", (W, H), 0)
    ImageDraw.Draw(vig).ellipse([-W * 0.28, -H * 0.34, W * 1.28, H * 1.34],
                                fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(190))
    vig = vig.point(lambda a: 255 - int((255 - a) * 0.55))
    img = Image.composite(img, Image.new("RGB", (W, H), (0, 0, 0)), vig)
    # very faint grain (kept tiny so JPEG stays small)
    noise = Image.effect_noise((W // 2, H // 2), 9).resize((W, H))
    img = Image.blend(img, Image.merge("RGB", (noise, noise, noise)), 0.028)
    return img


def save(img, name):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name)
    quality = 82
    while True:
        img.save(path, "JPEG", quality=quality, optimize=True,
                 progressive=True)
        size = os.path.getsize(path)
        if size < 350 * 1024 or quality <= 58:
            break
        quality -= 6
    print(f"{name:22s} {size / 1024:7.1f} KB  q={quality}")
    return path


# ---------------------------------------------------------------- cards
def rounded_card(w, h, fill, edge=(255, 255, 255), radius=26, edge_w=5):
    sp = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(sp)
    d.rounded_rectangle([2, 2, w - 3, h - 3], radius, fill=fill + (255,),
                        outline=edge + (255,), width=edge_w)
    # soft top sheen
    sheen = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).polygon([(0, 0), (w * 0.75, 0), (w * 0.25, h),
                                   (0, h)], fill=(255, 255, 255, 26))
    sp = Image.alpha_composite(sp, sheen)
    d = ImageDraw.Draw(sp)
    d.rounded_rectangle([2, 2, w - 3, h - 3], radius,
                        outline=edge + (255,), width=edge_w)
    return sp, d


def uno_card(color, label):
    sp, d = rounded_card(230, 340, color)
    oval = Image.new("RGBA", (230, 340), (0, 0, 0, 0))
    ImageDraw.Draw(oval).ellipse([42, 48, 188, 292], fill=(245, 245, 248, 255))
    oval = oval.rotate(-24, center=(115, 170), resample=Image.BICUBIC)
    sp = Image.alpha_composite(sp, oval)
    d = ImageDraw.Draw(sp)
    d.rounded_rectangle([2, 2, 227, 337], 26, outline=(255, 255, 255, 255),
                        width=5)
    d.text((115, 172), label, font=font(104), fill=color, anchor="mm",
           stroke_width=2, stroke_fill=(255, 255, 255))
    d.text((34, 38), label, font=font(40), fill=(255, 255, 255), anchor="mm")
    d.text((196, 304), label, font=font(40), fill=(255, 255, 255), anchor="mm")
    return sp


def playing_card(rank, suit, color):
    sp, d = rounded_card(240, 350, (232, 228, 218), edge=(120, 118, 110))
    d.text((38, 30), rank, font=font(52), fill=color, anchor="mm")
    d.text((38, 82), suit, font=font(46), fill=color, anchor="mm")
    d.text((202, 320), rank, font=font(52), fill=color, anchor="mm")
    d.text((120, 178), suit, font=font(150), fill=color, anchor="mm")
    d.rounded_rectangle([14, 14, 226, 336], 20, outline=color + (90,), width=2)
    return sp


def chip(color, label=""):
    sp = Image.new("RGBA", (150, 150), (0, 0, 0, 0))
    d = ImageDraw.Draw(sp)
    d.ellipse([4, 4, 146, 146], fill=color + (255,),
              outline=(240, 240, 240, 255), width=4)
    for i in range(8):
        a = i * math.pi / 4
        x, y = 75 + 62 * math.cos(a), 75 + 62 * math.sin(a)
        d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=(245, 245, 245, 255))
    d.ellipse([34, 34, 116, 116], fill=color + (255,),
              outline=(255, 255, 255, 200), width=3)
    if label:
        d.text((75, 77), label, font=font(34), fill=(255, 255, 255),
               anchor="mm")
    return sp


def chip_stack(img, x, y, color, n=5):
    for i in range(n):
        sp = chip(color)
        sp = sp.resize((150, 52))
        paste_rot(img, sp, x, y - i * 15, 0, shadow=(i == 0))
    return img


# ---------------------------------------------------------------- scenes
def home_bg():
    rng = random.Random(11)
    img = gradient([(0, (5, 6, 26)), (0.45, (16, 14, 52)),
                    (0.72, (38, 16, 74)), (1, (8, 8, 30))])
    img = stars(img, rng, 200, 430)
    img = glow(img, 800, 330, 620, 300, (88, 40, 200), 90, 120)
    img = glow(img, 150, 180, 300, 220, (0, 180, 255), 70, 100)
    img = glow(img, 1450, 180, 300, 220, (255, 40, 160), 70, 100)
    img = skyline(img, rng, 470, (13, 16, 42), 90, 250,
                  win_color=(150, 210, 255), win_alpha=110)
    # stadium bowl: concentric stand arcs + crowd
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for i, (rx, ry, col, wd) in enumerate([
            (1010, 560, (24, 26, 66), 120), (920, 500, (32, 30, 84), 90),
            (830, 445, (20, 22, 58), 80)]):
        d.ellipse([800 - rx, 800 - ry, 800 + rx, 800 + ry],
                  outline=col + (255,), width=wd)
    for rx, ry, col in [(1010, 560, (0, 220, 255)), (880, 478, (255, 45, 170)),
                        (760, 410, (120, 90, 255))]:
        d.arc([800 - rx, 800 - ry, 800 + rx, 800 + ry], 180, 360,
              fill=col + (230,), width=6)
    img = blend(img, ov)
    img = crowd(img, rng, 800, 800, 965, 532, 0.16,
                [(180, 220, 255), (255, 190, 220), (255, 240, 200),
                 (160, 255, 230)], 1300)
    img = crowd(img, rng, 800, 800, 800, 432, 0.13,
                [(200, 200, 255), (255, 220, 180)], 700)
    img = beams(img, [[(150, 150), (620, 720), (980, 720)],
                      [(1450, 150), (620, 720), (980, 720)]],
                alpha=30, blur=34)
    img = floodlight(img, 150, 150, 1, (0, 210, 255))
    img = floodlight(img, 1450, 150, -1, (255, 90, 200))
    # arena floor with neon rings
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([-260, 600, 1860, 1180], fill=(9, 16, 44, 255))
    for rx, ry, col, wd in [(820, 225, (0, 220, 255), 7),
                            (610, 162, (255, 45, 170), 5),
                            (390, 100, (140, 110, 255), 4)]:
        d.ellipse([800 - rx, 890 - ry, 800 + rx, 890 + ry],
                  outline=col + (210,), width=wd)
    d.line([60, 890, 1540, 890], fill=(0, 220, 255, 90), width=3)
    img = blend(img, ov)
    img = glow(img, 800, 900, 700, 150, (0, 160, 255), 60, 80)
    img = particles(img, rng, [(0, 230, 255), (255, 80, 190),
                               (255, 220, 120), (255, 255, 255)], 170, 3.4)
    return finish(img, 11)


def rps_bg():
    rng = random.Random(22)
    img = gradient([(0, (8, 10, 34)), (0.6, (14, 12, 44)), (1, (6, 6, 22))])
    # split versus backdrop
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.polygon([(0, 0), (940, 0), (560, H), (0, H)], fill=(8, 42, 92, 235))
    d.polygon([(940, 0), (W, 0), (W, H), (560, H)], fill=(92, 12, 40, 235))
    d.line([(940, 0), (560, H)], fill=(255, 220, 120, 255), width=7)
    for i in range(9):  # radiating speed lines from centre
        a = i * math.pi / 4.5 + 0.3
        d.line([800 + 300 * math.cos(a), 450 + 210 * math.sin(a),
                800 + 1050 * math.cos(a), 450 + 760 * math.sin(a)],
               fill=(255, 255, 255, 26), width=16)
    img = blend(img, ov)
    img = glow(img, 300, 380, 380, 320, (0, 170, 255), 95, 110)
    img = glow(img, 1310, 380, 380, 320, (255, 45, 110), 95, 110)
    img = glow(img, 800, 120, 320, 190, (255, 200, 80), 65, 90)
    # arena floor rings
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([-200, 640, 1800, 1150], fill=(7, 8, 26, 255))
    for rx, ry, col in [(760, 200, (0, 210, 255)), (540, 140, (255, 70, 130)),
                        (330, 84, (255, 210, 110))]:
        d.ellipse([800 - rx, 900 - ry, 800 + rx, 900 + ry],
                  outline=col + (190,), width=5)
    img = blend(img, ov)
    # ROCK: faceted stone, left
    rock = Image.new("RGBA", (460, 420), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rock)
    pts = [(70, 300), (40, 170), (120, 70), (250, 30), (380, 90),
           (420, 220), (360, 340), (180, 370)]
    rd.polygon(pts, fill=(52, 74, 110, 255), outline=(150, 225, 255, 255),
               width=6)
    facets = [([(120, 70), (250, 30), (240, 190), (110, 200)], (86, 118, 160)),
              ([(250, 30), (380, 90), (330, 210), (240, 190)], (64, 92, 132)),
              ([(110, 200), (240, 190), (230, 360), (70, 300)], (40, 58, 90)),
              ([(240, 190), (330, 210), (360, 340), (230, 360)], (74, 102, 142)),
              ([(40, 170), (120, 70), (110, 200)], (98, 132, 172))]
    for p, c in facets:
        rd.polygon(p, fill=c + (255,), outline=(20, 34, 58, 160), width=3)
    rd.line([(120, 70), (240, 190), (380, 90)], fill=(190, 240, 255, 220),
            width=4)
    paste_rot(img, rock, 285, 420, 6)
    # SCISSORS, right
    sci = Image.new("RGBA", (460, 460), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sci)
    sd.polygon([(215, 230), (90, 30), (150, 18), (255, 205)],
               fill=(205, 218, 235, 255), outline=(255, 160, 200, 255), width=4)
    sd.polygon([(245, 230), (375, 35), (315, 20), (205, 205)],
               fill=(168, 186, 210, 255), outline=(255, 160, 200, 255), width=4)
    sd.line([(150, 40), (238, 215)], fill=(255, 255, 255, 230), width=5)
    thick_line(sd, [(232, 218), (158, 292)], (255, 70, 130, 255), 30)
    thick_line(sd, [(232, 218), (308, 292)], (255, 70, 130, 255), 30)
    for cx in (150, 315):
        sd.ellipse([cx - 72, 252, cx + 72, 404], outline=(255, 70, 130, 255),
                   width=30)
        sd.ellipse([cx - 72, 252, cx + 72, 404], outline=(255, 190, 215, 255),
                   width=5)
    sd.ellipse([212, 200, 252, 240], fill=(255, 205, 90, 255),
               outline=(120, 80, 20, 255), width=4)
    paste_rot(img, sci, 1320, 420, -7)
    # PAPER sheet, top centre
    paper, pd = rounded_card(250, 320, (226, 224, 214), edge=(255, 214, 130),
                             radius=14)
    for i in range(6):
        y = 66 + i * 40
        pd.line([36, y, 214 - (i % 3) * 34, y], fill=(90, 100, 130, 200),
                width=7)
    pd.polygon([(250, 0), (250, 64), (186, 0)], fill=(180, 176, 162, 255))
    paste_rot(img, paper, 800, 185, -8)
    img = neon_text(img, "VS", 800, 470, 120, (255, 214, 110), alpha=150)
    img = particles(img, rng, [(255, 220, 130), (120, 225, 255),
                               (255, 130, 180)], 180, 3.2)
    return finish(img, 22, centre_alpha=96)


def runner_bg():
    rng = random.Random(33)
    img = gradient([(0, (22, 12, 58)), (0.34, (86, 32, 92)),
                    (0.55, (196, 74, 66)), (0.68, (244, 138, 62)),
                    (1, (26, 14, 34))])
    img = stars(img, rng, 130, 300)
    # low sun + glow at horizon
    img = glow(img, 800, 545, 460, 300, (255, 150, 60), 130, 110)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([690, 435, 910, 655], fill=(255, 196, 96, 255))
    for i, y in enumerate(range(560, 650, 18)):  # retro sun bands
        d.rectangle([680, y, 920, y + 4 + i * 2], fill=(196, 74, 66, 200))
    img = blend(img, ov)
    img = skyline(img, rng, 585, (58, 30, 78), 120, 330,
                  win_color=(255, 190, 110), win_alpha=90)
    img = skyline(img, rng, 610, (30, 18, 52), 70, 230,
                  win_color=(255, 205, 130), win_alpha=150)
    # birds
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(16):
        x, y = rng.uniform(80, 1520), rng.uniform(90, 380)
        s = rng.uniform(9, 20)
        d.arc([x - s, y - s * 0.6, x, y + s * 0.6], 200, 340,
              fill=(20, 12, 36, 230), width=3)
        d.arc([x, y - s * 0.6, x + s, y + s * 0.6], 200, 340,
              fill=(20, 12, 36, 230), width=3)
    img = blend(img, ov)
    # ground + railway tracks converging to horizon
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 600, W, H], fill=(24, 14, 36, 255))
    d.polygon([(430, H), (735, 600), (865, 600), (1170, H)],
              fill=(52, 34, 58, 255))  # track bed
    for i in range(15):  # sleepers, spacing grows toward viewer
        t = (i / 14) ** 1.7
        y = 608 + t * 300
        half = 62 + t * 330
        d.line([800 - half, y, 800 + half, y], fill=(96, 62, 62, 255),
               width=int(3 + t * 15))
    for x0, x1 in [(520, 762), (700, 792), (900, 808), (1080, 838)]:
        d.line([(x0, H), (x1, 602)], fill=(255, 176, 102, 255), width=6)
        d.line([(x0, H), (x1, 602)], fill=(255, 240, 210, 255), width=2)
    img = blend(img, ov)
    img = glow(img, 800, 900, 620, 130, (255, 120, 50), 55, 70)
    # side train silhouettes + poles/wires
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for (x0, flip) in [(0, 1), (W, -1)]:
        body = [(x0, 640), (x0 + 400 * flip, 612), (x0 + 430 * flip, 660),
                (x0 + 400 * flip, 730), (x0, 760)]
        d.polygon(body, fill=(30, 22, 56, 255), outline=(255, 170, 110, 200), width=3)
        d.line([(x0, 660), (x0 + 415 * flip, 640)], fill=(255, 140, 70, 255),
               width=6)
        d.line([(x0, 738), (x0 + 405 * flip, 712)], fill=(120, 200, 255, 220),
               width=5)
        for i in range(6):
            wx = x0 + (36 + i * 62) * flip
            d.rounded_rectangle([min(wx, wx + 40 * flip), 668 - i * 2,
                                 max(wx, wx + 40 * flip), 700 - i * 2], 6,
                                fill=(255, 206, 130, 235))
    for x in (210, 1390):
        d.line([x, 880, x, 470], fill=(14, 10, 30, 255), width=10)
        d.line([x - 70, 500, x + 70, 500], fill=(14, 10, 30, 255), width=8)
    d.line([(0, 470), (210, 500), (800, 545), (1390, 500), (W, 470)],
           fill=(18, 12, 34, 200), width=3)
    img = blend(img, ov)
    img = particles(img, rng, [(255, 190, 110), (255, 130, 90),
                               (255, 240, 200)], 120, 2.8)
    return finish(img, 33)


def uno_bg():
    rng = random.Random(44)
    img = gradient([(0, (10, 8, 30)), (0.5, (22, 10, 44)), (1, (8, 6, 24))])
    img = glow(img, 220, 200, 360, 260, (220, 40, 60), 75, 110)
    img = glow(img, 1380, 200, 360, 260, (30, 110, 255), 75, 110)
    img = glow(img, 800, 880, 720, 260, (0, 170, 110), 60, 100)
    img = bokeh(img, rng, [(255, 90, 90), (255, 210, 80), (80, 220, 140),
                           (90, 160, 255)], 30, 40)
    # oval table
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([-240, 520, 1840, 1240], fill=(74, 26, 34, 255))
    d.ellipse([-170, 565, 1770, 1210], fill=(16, 74, 66, 255))
    d.ellipse([-60, 630, 1660, 1180], outline=(255, 205, 110, 110), width=4)
    img = blend(img, ov)
    # floating corner cards
    paste_rot(img, uno_card((205, 32, 44), "7"), 205, 265, 16)
    paste_rot(img, uno_card((28, 96, 205), "3"), 1400, 255, -15)
    paste_rot(img, uno_card((240, 178, 24), "9"), 1395, 640, 12)
    paste_rot(img, uno_card((24, 158, 84), "5"), 200, 650, -12)
    # fan along the bottom edge
    fan = [((205, 32, 44), "2"), ((240, 178, 24), "8"),
           ((24, 158, 84), "4"), ((28, 96, 205), "6"),
           ((205, 32, 44), "1")]
    for i, (c, lab) in enumerate(fan):
        ang = -30 + i * 15
        x = 800 + (i - 2) * 215
        y = 905 - (30 - abs(ang)) * 1.1
        paste_rot(img, uno_card(c, lab), x, y, ang)
    chip_stack(img, 430, 760, (205, 32, 44), 5)
    chip_stack(img, 1175, 760, (28, 96, 205), 4)
    img = particles(img, rng, [(255, 220, 130), (255, 255, 255)], 110, 2.6)
    return finish(img, 44)


def tug_bg():
    rng = random.Random(55)
    img = gradient([(0, (6, 10, 34)), (0.5, (16, 20, 58)), (1, (8, 12, 30))])
    img = stars(img, rng, 120, 300)
    img = glow(img, 240, 300, 420, 300, (0, 130, 255), 90, 110)
    img = glow(img, 1360, 300, 420, 300, (255, 50, 60), 90, 110)
    # stands band + crowd + banners
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 120, W, 400], fill=(18, 22, 54, 255))
    for y in range(150, 400, 42):
        d.line([0, y, W, y], fill=(255, 255, 255, 22), width=3)
    d.polygon([(0, 120), (560, 120), (470, 205), (0, 205)],
              fill=(16, 84, 200, 255))
    d.polygon([(W, 120), (1040, 120), (1130, 205), (W, 205)],
              fill=(200, 32, 44, 255))
    d.rectangle([0, 392, W, 412], fill=(255, 214, 110, 255))
    img = blend(img, ov)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(1500):
        x, y = rng.uniform(0, W), rng.uniform(215, 390)
        r = rng.uniform(1.8, 3.6)
        c = rng.choice([(170, 210, 255), (255, 190, 190), (255, 240, 200),
                        (200, 255, 220)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=c + (rng.randint(90, 225),))
    img = blend(img, ov)
    img = beams(img, [[(130, 120), (430, 700), (760, 700)],
                      [(1470, 120), (840, 700), (1170, 700)]], alpha=28, blur=32)
    img = floodlight(img, 130, 118, 1, (120, 200, 255))
    img = floodlight(img, 1470, 118, -1, (255, 150, 150))
    # field with mowing stripes in perspective
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 610, W, H], fill=(12, 58, 40, 255))
    for i in range(8):
        if i % 2:
            continue
        x_top = i * 200
        d.polygon([(x_top, 610), (x_top + 200, 610),
                   (800 + (x_top + 200 - 800) * 1.7, H),
                   (800 + (x_top - 800) * 1.7, H)], fill=(20, 84, 54, 255))
    d.line([800, 610, 800, H], fill=(255, 255, 255, 170), width=6)
    d.ellipse([620, 660, 980, 850], outline=(255, 255, 255, 110), width=5)
    img = blend(img, ov)

    def puller(img, x, ground, s, facing, rim):
        """Leaning silhouette figure hauling the rope."""
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        hip = (x, ground - 150 * s)
        shoulder = (x - facing * 62 * s, ground - 268 * s)
        head = (shoulder[0] - facing * 16 * s, shoulder[1] - 52 * s)
        hands = (x + facing * 118 * s, ground - 218)
        knee_f = (x + facing * 58 * s, ground - 78 * s)
        foot_f = (x + facing * 96 * s, ground)
        knee_b = (x - facing * 72 * s, ground - 84 * s)
        foot_b = (x - facing * 128 * s, ground)
        for off, col, wmul in [(-facing * 5, rim + (255,), 1.14),
                               (0, (9, 12, 28, 255), 1.0)]:
            def P(p):
                return (p[0] + off, p[1])
            thick_line(d, [P(hip), P(shoulder)], col, int(46 * s * wmul))
            thick_line(d, [P(shoulder), P(hands)], col, int(26 * s * wmul))
            thick_line(d, [P(hip), P(knee_f), P(foot_f)], col, int(32 * s * wmul))
            thick_line(d, [P(hip), P(knee_b), P(foot_b)], col, int(32 * s * wmul))
            r = 34 * s * wmul
            d.ellipse([head[0] + off - r, head[1] - r,
                       head[0] + off + r, head[1] + r], fill=col)
        return blend(img, ov)

    for (x, s) in [(180, 1.06), (360, 0.94), (520, 0.82)]:
        img = puller(img, x, 852, s, 1, (60, 170, 255))
    for (x, s) in [(1420, 1.06), (1240, 0.94), (1080, 0.82)]:
        img = puller(img, x, 852, s, -1, (255, 80, 90))
    # the rope, with twisted stripes and a centre flag
    rope = Image.new("RGBA", (W, 44), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rope)
    rd.rounded_rectangle([0, 6, W, 38], 16, fill=(196, 158, 104, 255))
    for x in range(-40, W, 34):
        rd.line([x, 40, x + 26, 4], fill=(140, 104, 62, 255), width=9)
        rd.line([x + 12, 40, x + 38, 4], fill=(232, 198, 142, 255), width=4)
    mask = Image.new("L", (W, 44), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 6, W, 38], 16, fill=255)
    rope.putalpha(mask)
    img.paste(rope, (0, 618), rope)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.line([800, 612, 800, 700], fill=(255, 255, 255, 255), width=5)
    d.polygon([(800, 640), (878, 662), (800, 690)], fill=(255, 205, 60, 255))
    img = blend(img, ov)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for (x, s, facing, rim) in [(180, 1.06, 1, (60, 170, 255)),
                                (360, 0.94, 1, (60, 170, 255)),
                                (520, 0.82, 1, (60, 170, 255)),
                                (1420, 1.06, -1, (255, 80, 90)),
                                (1240, 0.94, -1, (255, 80, 90)),
                                (1080, 0.82, -1, (255, 80, 90))]:
        gx, gy = x + facing * 118 * s, 852 - 218
        d.ellipse([gx - 17, gy - 17, gx + 17, gy + 17],
                  fill=(9, 12, 28, 255), outline=rim + (255,), width=4)
    img = blend(img, ov)
    img = particles(img, rng, [(255, 230, 170), (160, 215, 255),
                               (255, 170, 170)], 110, 2.6)
    return finish(img, 55, centre_alpha=92)


def math_bg():
    rng = random.Random(66)
    img = gradient([(0, (10, 26, 24)), (0.55, (13, 38, 34)), (1, (7, 20, 20))])
    # chalk smudges
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(46):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        rx, ry = rng.uniform(70, 260), rng.uniform(18, 60)
        d.ellipse([x - rx, y - ry, x + rx, y + ry],
                  fill=(210, 235, 225, rng.randint(5, 15)))
    img = blend(img, ov, 26)
    img = glow(img, 240, 210, 340, 240, (60, 230, 190), 52, 110)
    img = glow(img, 1370, 700, 360, 250, (255, 190, 80), 48, 110)
    img = glow(img, 1400, 180, 300, 220, (120, 160, 255), 50, 100)
    chalk = (225, 242, 235)
    items = [("π ≈ 3.14", 235, 150, 58, -4), ("√144 = 12", 250, 300, 50, 3),
             ("7 × 8 = 56", 215, 455, 52, -3), ("x² + y²", 240, 610, 56, 4),
             ("÷  %  =", 225, 755, 58, -2), ("∑  ∞", 1370, 150, 62, 3),
             ("a²+b²=c²", 1365, 295, 50, -3), ("3 + 5 × 2", 1385, 450, 50, 2),
             ("θ = 90°", 1375, 600, 54, -4), ("1/2  3/4", 1360, 745, 52, 3),
             ("+  −  ×", 800, 105, 54, 0), ("9  6  3", 800, 812, 50, 0)]
    for text, x, y, size, ang in items:
        sp = text_sprite(text, size, chalk + (205,))
        sp = sp.filter(ImageFilter.GaussianBlur(0.7))
        paste_rot(img, sp, x, y, ang, shadow=False)
    # geometry doodles: triangle top-left area, circle, graph bottom-right
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    tri = [(470, 235), (610, 235), (470, 105)]
    d.polygon(tri, outline=chalk + (190,), width=5)
    d.rectangle([470, 208, 497, 235], outline=chalk + (190,), width=4)
    d.ellipse([985, 95, 1135, 245], outline=(255, 214, 140, 200), width=5)
    d.line([1060, 170, 1135, 170], fill=(255, 214, 140, 200), width=4)
    d.text((1096, 140), "r", font=font(40, False), fill=(255, 214, 140, 220),
           anchor="mm")
    gx, gy = 1010, 800
    d.line([gx, gy, gx + 240, gy], fill=chalk + (180,), width=4)
    d.line([gx, gy, gx, gy - 190], fill=chalk + (180,), width=4)
    pts = [(gx + i * 12, gy - 8 - (i * i) * 0.42) for i in range(20)]
    d.line(pts, fill=(140, 240, 210, 230), width=5)
    for i in range(1, 5):
        d.line([gx + i * 55, gy - 7, gx + i * 55, gy + 7],
               fill=chalk + (160,), width=3)
    img = blend(img, ov)
    # wooden frame + chalk tray
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for inset, col in [(0, (74, 48, 28)), (26, (104, 68, 38))]:
        d.rectangle([inset, inset, W - inset, H - inset],
                    outline=col + (255,), width=26)
    d.rectangle([330, 852, 1270, 880], fill=(104, 68, 38, 255))
    for x, c in [(520, (245, 245, 245)), (600, (255, 220, 130)),
                 (680, (150, 230, 255))]:
        d.rounded_rectangle([x, 836, x + 64, 852], 7, fill=c + (255,))
    d.rounded_rectangle([950, 826, 1060, 854], 6, fill=(70, 44, 30, 255))
    d.rectangle([950, 846, 1060, 854], fill=(200, 190, 175, 255))
    img = blend(img, ov)
    img = particles(img, rng, [(220, 245, 235), (255, 226, 160)], 90, 2.2)
    return finish(img, 66)


def water_bg():
    rng = random.Random(77)
    img = gradient([(0, (4, 26, 62)), (0.45, (6, 54, 104)),
                    (0.78, (8, 84, 128)), (1, (4, 34, 70))])
    img = glow(img, 420, 120, 520, 260, (90, 210, 255), 95, 110)
    img = glow(img, 1250, 780, 460, 260, (0, 190, 220), 70, 110)
    # god rays
    img = beams(img, [[(180, 0), (330, 0), (560, H), (300, H)],
                      [(520, 0), (620, 0), (900, H), (700, H)],
                      [(1020, 0), (1120, 0), (1420, H), (1240, H)]],
                color=(170, 235, 255), alpha=30, blur=30)
    # cliffs either side
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.polygon([(0, 0), (330, 0), (270, 260), (330, 520), (230, H), (0, H)],
              fill=(10, 30, 52, 255))
    d.polygon([(0, 0), (200, 0), (150, 300), (205, 560), (110, H), (0, H)],
              fill=(16, 44, 70, 255))
    d.polygon([(W, 0), (1330, 0), (1400, 300), (1330, 580), (1420, H), (W, H)],
              fill=(10, 30, 52, 255))
    for _ in range(60):  # rock facet strokes
        side = rng.choice([0, 1])
        x = rng.uniform(10, 280) if side == 0 else rng.uniform(1340, 1590)
        y = rng.uniform(0, H)
        d.line([x, y, x + rng.uniform(-50, 50), y + rng.uniform(24, 80)],
               fill=(70, 140, 180, 90), width=4)
    img = blend(img, ov)
    # waterfall streams spilling from the left cliff
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for i in range(26):
        x0 = 268 + i * 7 + rng.uniform(-4, 4)
        pts = [(x0 + math.sin((y + i * 40) / 90.0) * 9, y)
               for y in range(120, 830, 46)]
        d.line(pts, fill=(190, 240, 255, rng.randint(60, 150)),
               width=rng.randint(3, 7))
    img = blend(img, ov, 3)
    # foam + pool ripples at the base
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 800, W, H], fill=(6, 60, 104, 190))
    for _ in range(90):
        x, y = rng.uniform(180, 620), rng.uniform(790, 875)
        rx = rng.uniform(14, 62)
        d.ellipse([x - rx, y - 7, x + rx, y + 7],
                  fill=(225, 250, 255, rng.randint(50, 150)))
    for i in range(5):
        d.ellipse([800 - 180 - i * 130, 838 - i * 9,
                   800 + 180 + i * 130, 872 + i * 9],
                  outline=(170, 235, 255, 120 - i * 18), width=3)
    img = blend(img, ov, 2)
    # big translucent bottle, right foreground
    bottle = Image.new("RGBA", (330, 640), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bottle)
    bd.rounded_rectangle([118, 6, 212, 58], 10, fill=(24, 150, 220, 255),
                         outline=(200, 245, 255, 255), width=4)
    for x in range(130, 205, 14):
        bd.line([x, 10, x, 54], fill=(12, 100, 170, 255), width=5)
    bd.polygon([(128, 58), (202, 58), (238, 150), (92, 150)],
               fill=(150, 225, 255, 90), outline=(205, 248, 255, 230), width=5)
    bd.rounded_rectangle([62, 148, 268, 628], 52, fill=(120, 210, 255, 70),
                         outline=(210, 250, 255, 240), width=6)
    # water inside, wavy surface
    wave = [(70, 300 + math.sin(x / 34.0) * 10) for x in range(70, 262, 12)]
    bd.polygon(wave + [(260, 590), (240, 620), (90, 620), (70, 590)],
               fill=(16, 130, 220, 190))
    for y in (392, 452, 512):
        bd.line([76, y, 254, y], fill=(220, 250, 255, 70), width=5)
    bd.rounded_rectangle([92, 180, 122, 560], 14, fill=(255, 255, 255, 110))
    # droplet label
    bd.ellipse([128, 372, 202, 452], fill=(240, 252, 255, 235))
    bd.polygon([(165, 322), (196, 392), (134, 392)], fill=(240, 252, 255, 235))
    bd.ellipse([146, 398, 168, 430], fill=(90, 200, 250, 255))
    paste_rot(img, bottle, 1235, 500, 4)
    # bubbles everywhere but the calm centre
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(130):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        if in_centre(x, y, 380, 230):
            continue
        r = rng.uniform(4, 30)
        d.ellipse([x - r, y - r, x + r, y + r],
                  outline=(205, 245, 255, rng.randint(90, 200)), width=2)
        d.ellipse([x - r * 0.45, y - r * 0.55, x - r * 0.12, y - r * 0.22],
                  fill=(255, 255, 255, 190))
    img = blend(img, ov, 1)
    img = particles(img, rng, [(190, 240, 255), (255, 255, 255)], 110, 2.6)
    return finish(img, 77)


def xox_bg():
    rng = random.Random(88)
    img = gradient([(0, (7, 8, 30)), (0.55, (13, 12, 46)), (1, (6, 6, 24))])
    img = glow(img, 300, 240, 400, 300, (0, 190, 255), 80, 115)
    img = glow(img, 1310, 660, 420, 300, (255, 45, 150), 80, 115)
    img = bokeh(img, rng, [(0, 210, 255), (255, 70, 170), (140, 120, 255)],
                24, 38)
    # board panel
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rounded_rectangle([360, 105, 1240, 795], 42, fill=(12, 14, 42, 235),
                        outline=(90, 110, 255, 160), width=4)
    img = blend(img, ov)
    # neon grid (drawn on its own layer so it can glow)
    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for x in (653, 947):
        gd.line([x, 140, x, 760], fill=(150, 225, 255, 255), width=13)
    for y in (335, 565):
        gd.line([395, y, 1205, y], fill=(150, 225, 255, 255), width=13)
    img = blend(img, grid.filter(ImageFilter.GaussianBlur(16)))
    img = blend(img, grid)

    def neon_x(cx, cy, s, color):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        thick_line(d, [(cx - s, cy - s), (cx + s, cy + s)], color + (255,), 34)
        thick_line(d, [(cx + s, cy - s), (cx - s, cy + s)], color + (255,), 34)
        out = blend(img, layer.filter(ImageFilter.GaussianBlur(18)))
        out = blend(out, layer)
        core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        cd = ImageDraw.Draw(core)
        thick_line(cd, [(cx - s, cy - s), (cx + s, cy + s)],
                   (240, 255, 255, 255), 10)
        thick_line(cd, [(cx + s, cy - s), (cx - s, cy + s)],
                   (240, 255, 255, 255), 10)
        return blend(out, core)

    def neon_o(cx, cy, r, color):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse([cx - r, cy - r, cx + r, cy + r],
                                      outline=color + (255,), width=34)
        out = blend(img, layer.filter(ImageFilter.GaussianBlur(18)))
        out = blend(out, layer)
        core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(core).ellipse([cx - r, cy - r, cx + r, cy + r],
                                     outline=(255, 240, 250, 255), width=10)
        return blend(out, core)

    img = neon_x(507, 220, 72, (0, 215, 255))
    img = neon_o(1093, 220, 78, (255, 55, 160))
    img = neon_o(507, 680, 78, (255, 55, 160))
    img = neon_x(1093, 680, 72, (0, 215, 255))
    # faint ghost marks in the edge-centre cells, centre cell left empty
    img = neon_x(800, 220, 54, (40, 90, 140))
    img = neon_o(800, 680, 58, (120, 40, 90))
    # floor reflection streaks
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(46):
        x = rng.uniform(360, 1240)
        y = rng.uniform(812, 888)
        ln = rng.uniform(30, 150)
        c = rng.choice([(0, 215, 255), (255, 55, 160)])
        d.line([x, y, x + ln, y], fill=c + (rng.randint(40, 120),), width=3)
    img = blend(img, ov, 3)
    img = particles(img, rng, [(140, 230, 255), (255, 150, 210),
                               (255, 255, 255)], 150, 3.0)
    return finish(img, 88)


def disc_sprite(color, dark, r=64):
    sp = Image.new("RGBA", (r * 2 + 8, r * 2 + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(sp)
    c = r + 4
    d.ellipse([4, 4, c + r, c + r], fill=color + (255,),
              outline=dark + (255,), width=5)
    d.ellipse([c - r * 0.68, c - r * 0.68, c + r * 0.68, c + r * 0.68],
              outline=dark + (160,), width=6)
    d.ellipse([c - r * 0.4, c - r * 0.4, c + r * 0.4, c + r * 0.4],
              fill=lerp(color, (255, 255, 255), 0.16) + (255,))
    d.ellipse([c - r * 0.62, c - r * 0.78, c - r * 0.18, c - r * 0.42],
              fill=(255, 255, 255, 120))
    return sp


def four_bg():
    rng = random.Random(99)
    img = gradient([(0, (6, 10, 36)), (0.55, (12, 18, 58)), (1, (6, 8, 28))])
    img = glow(img, 260, 220, 380, 280, (255, 60, 70), 72, 110)
    img = glow(img, 1350, 220, 380, 280, (255, 200, 50), 66, 110)
    img = glow(img, 800, 900, 760, 240, (40, 110, 255), 62, 100)
    img = bokeh(img, rng, [(255, 90, 90), (255, 215, 90), (90, 160, 255)],
                24, 36)
    # board frame + legs
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.polygon([(330, 800), (430, 800), (380, 900), (270, 900)],
              fill=(14, 34, 96, 255))
    d.polygon([(1170, 800), (1270, 800), (1330, 900), (1220, 900)],
              fill=(14, 34, 96, 255))
    d.rounded_rectangle([255, 150, 1345, 825], 46, fill=(20, 62, 168, 255),
                        outline=(110, 190, 255, 220), width=6)
    d.rounded_rectangle([282, 177, 1318, 798], 34, outline=(8, 28, 84, 255),
                        width=5)
    img = blend(img, ov)
    # holes: empty dark wells (centre stays calm), discs along the bottom
    cols, rows = 7, 6
    x0, y0, dx, dy = 375, 258, 141.5, 102
    filled = {(0, 5): "r", (1, 5): "y", (2, 5): "r", (3, 5): "y",
              (4, 5): "r", (5, 5): "y", (6, 5): "r",
              (0, 4): "y", (1, 4): "r", (5, 4): "r", (6, 4): "y",
              (0, 3): "r", (6, 3): "r"}
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for r_ in range(rows):
        for c_ in range(cols):
            cx, cy = x0 + c_ * dx, y0 + r_ * dy
            d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46],
                      fill=(7, 14, 44, 255), outline=(6, 24, 74, 255), width=5)
            d.arc([cx - 46, cy - 46, cx + 46, cy + 46], 15, 165,
                  fill=(130, 200, 255, 150), width=5)
    img = blend(img, ov)
    red = disc_sprite((222, 38, 52), (130, 14, 28), 45)
    yel = disc_sprite((248, 196, 36), (170, 120, 10), 45)
    for (c_, r_), kind in filled.items():
        paste_rot(img, red if kind == "r" else yel,
                  x0 + c_ * dx, y0 + r_ * dy, 0, shadow=False)
    # falling discs with motion streaks, top corners
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for x, col in [(205, (255, 90, 90)), (1400, (255, 220, 90))]:
        for i in range(5):
            d.line([x - 44 + i * 22, 30, x - 44 + i * 22, 108],
                   fill=col + (110,), width=6)
    img = blend(img, ov, 3)
    paste_rot(img, disc_sprite((222, 38, 52), (130, 14, 28), 62), 205, 185, 0)
    paste_rot(img, disc_sprite((248, 196, 36), (170, 120, 10), 62), 1400, 185, 0)
    paste_rot(img, disc_sprite((248, 196, 36), (170, 120, 10), 50), 150, 700, 0)
    paste_rot(img, disc_sprite((222, 38, 52), (130, 14, 28), 50), 1455, 700, 0)
    img = particles(img, rng, [(255, 200, 120), (160, 210, 255),
                               (255, 160, 160)], 120, 2.8)
    return finish(img, 99)


def memory_card(symbol, color, face=True):
    if not face:  # patterned card back with a glowing ?
        sp, d = rounded_card(220, 310, (38, 26, 84), edge=color)
        for x in range(-310, 220, 34):
            d.line([x, 310, x + 310, 0], fill=color + (70,), width=3)
            d.line([x, 0, x + 310, 310], fill=color + (70,), width=3)
        d.rounded_rectangle([16, 16, 204, 294], 20, outline=color + (220,),
                            width=4)
        d.text((110, 158), "?", font=font(150), fill=(255, 240, 200),
               anchor="mm", stroke_width=3, stroke_fill=color)
        return sp
    sp, d = rounded_card(220, 310, (34, 30, 72), edge=color)
    d.rounded_rectangle([16, 16, 204, 294], 20, outline=color + (150,),
                        width=3)
    cx, cy = 110, 155
    if symbol == "star":
        d.polygon(star_pts(cx, cy, 74), fill=color + (255,),
                  outline=(255, 255, 255, 255), width=4)
    elif symbol == "heart":
        d.ellipse([cx - 66, cy - 58, cx - 2, cy + 8], fill=color + (255,))
        d.ellipse([cx + 2, cy - 58, cx + 66, cy + 8], fill=color + (255,))
        d.polygon([(cx - 62, cy - 16), (cx + 62, cy - 16), (cx, cy + 78)],
                  fill=color + (255,))
    elif symbol == "moon":
        d.ellipse([cx - 62, cy - 74, cx + 62, cy + 74], fill=color + (255,))
        d.ellipse([cx - 18, cy - 88, cx + 92, cy + 60], fill=(34, 30, 72, 255))
        d.polygon(star_pts(cx + 52, cy - 52, 26), fill=(255, 240, 200, 255))
    elif symbol == "diamond":
        d.polygon([(cx, cy - 82), (cx + 58, cy), (cx, cy + 82),
                   (cx - 58, cy)], fill=color + (255,),
                  outline=(255, 255, 255, 255), width=4)
        d.line([cx - 58, cy, cx + 58, cy], fill=(255, 255, 255, 200), width=4)
    elif symbol == "bolt":
        d.polygon([(cx + 22, cy - 86), (cx - 46, cy + 18), (cx - 2, cy + 18),
                   (cx - 26, cy + 86), (cx + 50, cy - 24), (cx + 4, cy - 24)],
                  fill=color + (255,), outline=(255, 255, 255, 255), width=4)
    else:  # clover
        for dx, dy in [(0, -42), (-42, 8), (42, 8)]:
            d.ellipse([cx + dx - 38, cy + dy - 38, cx + dx + 38, cy + dy + 38],
                      fill=color + (255,))
        thick_line(d, [(cx, cy + 30), (cx - 8, cy + 84)], color + (255,), 13)
    return sp


def memory_bg():
    rng = random.Random(111)
    img = gradient([(0, (12, 8, 40)), (0.55, (30, 14, 66)), (1, (10, 8, 34))])
    img = stars(img, rng, 190, 700)
    img = glow(img, 260, 250, 380, 300, (150, 80, 255), 85, 115)
    img = glow(img, 1350, 650, 400, 300, (255, 90, 180), 75, 115)
    img = glow(img, 800, 90, 520, 200, (80, 200, 255), 55, 100)
    img = bokeh(img, rng, [(190, 140, 255), (255, 170, 220), (140, 230, 255)],
                26, 40)
    # string of lights across the top
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    pts = [(x, 58 + math.sin(x / W * math.pi) * 66) for x in range(0, W + 1, 40)]
    d.line(pts, fill=(255, 255, 255, 90), width=3)
    bulb_cols = [(255, 205, 90), (255, 120, 180), (120, 230, 255),
                 (170, 255, 190)]
    for i, x in enumerate(range(70, W, 118)):
        y = 58 + math.sin(x / W * math.pi) * 66
        c = bulb_cols[i % 4]
        d.line([x, y, x, y + 20], fill=(255, 255, 255, 140), width=3)
        d.ellipse([x - 11, y + 18, x + 11, y + 42], fill=c + (255,))
    img = blend(img, ov, 2)
    # floating cards around the edges, centre left open
    cards = [(memory_card("star", (255, 205, 70)), 215, 330, 13),
             (memory_card("?", (150, 120, 255), face=False), 240, 690, -11),
             (memory_card("moon", (255, 226, 150)), 1385, 320, -13),
             (memory_card("heart", (255, 90, 140)), 1360, 690, 11),
             (memory_card("diamond", (90, 220, 255)), 560, 185, -8),
             (memory_card("bolt", (255, 190, 70)), 1050, 185, 8),
             (memory_card("clover", (110, 235, 160)), 540, 770, 9),
             (memory_card("?", (255, 130, 200), face=False), 1070, 770, -9)]
    for sp, x, y, ang in cards:
        sp = sp.resize((int(sp.width * 0.82), int(sp.height * 0.82)))
        paste_rot(img, sp, x, y, ang)
    img = particles(img, rng, [(255, 230, 170), (210, 180, 255),
                               (255, 255, 255)], 170, 3.0)
    return finish(img, 111)


def cactus(d, x, base_y, h, color, rim):
    w = h * 0.13
    for off, col in [(-4, rim), (0, color)]:
        d.rounded_rectangle([x - w / 2 + off, base_y - h, x + w / 2 + off,
                             base_y], w / 2, fill=col)
        # left arm
        thick_line(d, [(x + off, base_y - h * 0.55),
                       (x - w * 1.7 + off, base_y - h * 0.55),
                       (x - w * 1.7 + off, base_y - h * 0.82)], col, int(w * 0.72))
        # right arm
        thick_line(d, [(x + off, base_y - h * 0.42),
                       (x + w * 1.7 + off, base_y - h * 0.42),
                       (x + w * 1.7 + off, base_y - h * 0.68)], col, int(w * 0.72))


def dino_bg():
    rng = random.Random(122)
    img = gradient([(0, (26, 14, 62)), (0.34, (104, 36, 88)),
                    (0.56, (214, 92, 62)), (0.7, (250, 158, 72)),
                    (1, (52, 26, 40))])
    img = stars(img, rng, 150, 300)
    img = glow(img, 430, 520, 430, 300, (255, 160, 70), 120, 110)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([315, 405, 545, 635], fill=(255, 205, 110, 255))
    img = blend(img, ov)
    # mesas, layered
    for base_y, col, seed in [(618, (122, 56, 72), 3), (668, (84, 38, 58), 7)]:
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        r2 = random.Random(seed)
        x = -60
        while x < W + 60:
            mw = r2.randint(240, 460)
            mh = r2.randint(70, 170)
            d.polygon([(x, base_y + 130), (x + mw * 0.2, base_y - mh),
                       (x + mw * 0.8, base_y - mh), (x + mw, base_y + 130)],
                      fill=col + (255,))
            d.line([(x + mw * 0.2, base_y - mh), (x + mw * 0.8, base_y - mh)],
                   fill=(255, 170, 110, 160), width=5)
            x += mw + r2.randint(30, 130)
        img = blend(img, ov)
    img = hills(img, rng, 700, 26, (58, 30, 46), seed_off=1.7)
    img = hills(img, rng, 782, 20, (36, 20, 34), seed_off=4.2)
    # ground detail: pebbles + dry tufts
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(120):
        x, y = rng.uniform(0, W), rng.uniform(790, 895)
        if rng.random() < 0.5:
            r = rng.uniform(3, 10)
            d.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5],
                      fill=(120, 70, 70, rng.randint(80, 170)))
        else:
            for da in (-0.5, -0.2, 0.15, 0.45):
                d.line([x, y, x + math.sin(da) * 26, y - 24],
                       fill=(150, 96, 62, 170), width=3)
    img = blend(img, ov)
    # cacti silhouettes
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    cactus(d, 175, 838, 330, (18, 26, 34, 255), (255, 150, 90, 200))
    cactus(d, 345, 862, 190, (22, 30, 38, 255), (255, 150, 90, 160))
    cactus(d, 1470, 850, 240, (18, 26, 34, 255), (255, 150, 90, 180))
    img = blend(img, ov)
    # T-rex silhouette, right of centre, facing left
    dino = Image.new("RGBA", (620, 470), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dino)
    body = (20, 18, 34, 255)
    far = (34, 28, 48, 255)
    rim = (255, 158, 92, 255)
    # far leg
    thick_line(dd, [(392, 300), (430, 392), (402, 452)], far, 44)
    dd.polygon([(378, 452), (452, 452), (420, 430)], fill=far)
    # tail + body
    dd.polygon([(380, 190), (612, 118), (398, 300)], fill=body)
    dd.polygon([(150, 150), (300, 118), (420, 180), (398, 318),
                (258, 348), (168, 272)], fill=body)
    # neck + head with open jaw
    dd.polygon([(168, 150), (120, 78), (52, 58), (8, 88), (26, 128),
                (104, 142), (150, 196)], fill=body)
    dd.polygon([(30, 140), (112, 150), (86, 186), (24, 172)], fill=body)
    for i in range(5):  # teeth
        tx = 34 + i * 18
        dd.polygon([(tx, 132), (tx + 9, 132), (tx + 4, 148)],
                   fill=(245, 238, 220, 255))
    # near leg
    dd.polygon([(262, 300), (352, 300), (330, 392), (268, 392)], fill=body)
    thick_line(dd, [(300, 378), (288, 448)], body, 42)
    dd.polygon([(252, 458), (348, 458), (312, 432), (268, 432)], fill=body)
    for tx in (330, 306, 282):  # toe claws
        dd.polygon([(tx, 458), (tx + 26, 458), (tx + 8, 444)],
                   fill=(245, 238, 220, 255))
    # little arm
    thick_line(dd, [(196, 252), (168, 300), (196, 318)], body, 24)
    # sunset rim light along the back + glowing eye
    dd.line([(52, 60), (122, 80), (170, 148), (302, 120), (420, 182),
             (610, 120)], fill=rim, width=7)
    dd.ellipse([86, 88, 104, 106], fill=(255, 196, 80, 255))
    paste_rot(img, dino, 1120, 600, 0)
    # birds
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(12):
        x, y = rng.uniform(700, 1520), rng.uniform(90, 330)
        s = rng.uniform(10, 20)
        d.arc([x - s, y - s * 0.6, x, y + s * 0.6], 200, 340,
              fill=(26, 14, 40, 235), width=3)
        d.arc([x, y - s * 0.6, x + s, y + s * 0.6], 200, 340,
              fill=(26, 14, 40, 235), width=3)
    img = blend(img, ov)
    img = particles(img, rng, [(255, 200, 140), (255, 160, 110)], 100, 2.6,
                    y_range=(300, H))
    return finish(img, 122)


def cards_bg():
    rng = random.Random(133)
    img = gradient([(0, (6, 24, 22)), (0.55, (10, 44, 38)), (1, (5, 20, 18))])
    img = glow(img, 800, 120, 620, 280, (255, 205, 120), 62, 120)
    img = glow(img, 200, 760, 380, 260, (220, 50, 70), 55, 110)
    img = glow(img, 1400, 760, 380, 260, (60, 140, 255), 55, 110)
    img = bokeh(img, rng, [(255, 220, 150), (255, 170, 170), (160, 255, 215)],
                26, 36)
    # felt table
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([-260, 470, 1860, 1300], fill=(66, 36, 24, 255))
    d.ellipse([-185, 522, 1785, 1260], fill=(13, 74, 54, 255))
    d.ellipse([-60, 600, 1660, 1200], outline=(255, 215, 140, 120), width=4)
    for _ in range(500):  # felt speckle
        x, y = rng.uniform(0, W), rng.uniform(560, H)
        d.ellipse([x, y, x + 3, y + 3], fill=(255, 255, 255, rng.randint(4, 14)))
    img = blend(img, ov)
    # fans bottom-left and bottom-right
    left = [("A", "♠", (32, 34, 48)), ("K", "♥", (196, 34, 52)),
            ("Q", "♦", (196, 34, 52)), ("J", "♣", (32, 34, 48))]
    for i, (rank, suit, col) in enumerate(left):
        paste_rot(img, playing_card(rank, suit, col),
                  185 + i * 118, 760 - abs(i - 1.5) * 26, -26 + i * 17)
    right = [("10", "♦", (196, 34, 52)), ("9", "♠", (32, 34, 48)),
             ("A", "♥", (196, 34, 52)), ("K", "♣", (32, 34, 48))]
    for i, (rank, suit, col) in enumerate(right):
        paste_rot(img, playing_card(rank, suit, col),
                  1060 + i * 118, 760 - abs(i - 1.5) * 26, -26 + i * 17)
    # a face-down card + chips up top corners
    back, bd = rounded_card(240, 350, (128, 26, 44), edge=(240, 220, 190))
    for x in range(-350, 240, 30):
        bd.line([x, 350, x + 350, 0], fill=(255, 215, 150, 80), width=3)
        bd.line([x, 0, x + 350, 350], fill=(255, 215, 150, 80), width=3)
    bd.rounded_rectangle([18, 18, 222, 332], 20, outline=(255, 230, 180, 230),
                         width=4)
    bd.text((120, 178), "♠", font=font(120), fill=(255, 230, 180), anchor="mm")
    paste_rot(img, back, 215, 250, -14)
    paste_rot(img, playing_card("A", "♦", (196, 34, 52)), 1390, 250, 14)
    chip_stack(img, 520, 300, (196, 34, 52), 5)
    chip_stack(img, 1090, 300, (32, 90, 200), 4)
    paste_rot(img, chip((24, 150, 90), "25"), 800, 215, 0)
    img = particles(img, rng, [(255, 226, 160), (255, 255, 255)], 100, 2.6)
    return finish(img, 133)


def minis_bg():
    rng = random.Random(144)
    img = gradient([(0, (8, 6, 30)), (0.55, (20, 10, 52)), (1, (8, 6, 28))])
    img = stars(img, rng, 160, 640)
    img = glow(img, 240, 230, 380, 290, (255, 60, 170), 78, 115)
    img = glow(img, 1370, 230, 380, 290, (0, 200, 255), 78, 115)
    img = glow(img, 800, 900, 760, 260, (130, 70, 255), 70, 110)
    # marquee bulbs along the top
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    cols = [(255, 205, 80), (255, 90, 180), (90, 230, 255), (150, 255, 170)]
    for i, x in enumerate(range(46, W, 92)):
        c = cols[i % 4]
        d.ellipse([x - 13, 30, x + 13, 56], fill=c + (255,))
        d.ellipse([x - 13, H - 56, x + 13, H - 30], fill=c + (200,))
    img = blend(img, ov, 3)
    # perspective arcade grid floor
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 690, W, H], fill=(10, 8, 34, 255))
    for i in range(-8, 9):
        d.line([800 + i * 62, 690, 800 + i * 240, H],
               fill=(0, 220, 255, 120), width=3)
    for i in range(6):
        y = 700 + (i ** 1.8) * 13
        d.line([0, y, W, y], fill=(255, 70, 190, 130), width=3)
    img = blend(img, ov)
    # --- collage shapes around the border
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    # chomper wedge, top-left
    d.pieslice([96, 116, 316, 336], 38, 322, fill=(255, 214, 54, 255))
    for i in range(3):
        x = 352 + i * 62
        d.ellipse([x, 208, x + 30, 238], fill=(255, 240, 200, 255))
    # ghost, top-right
    gx, gy = 1290, 130
    d.pieslice([gx, gy, gx + 190, gy + 200], 180, 360, fill=(255, 105, 190, 255))
    d.rectangle([gx, gy + 100, gx + 190, gy + 235], fill=(255, 105, 190, 255))
    for i in range(4):
        x = gx + i * 48
        d.polygon([(x, gy + 235), (x + 24, gy + 196), (x + 48, gy + 235)],
                  fill=(10, 8, 34, 255))
    for ex in (gx + 48, gx + 118):
        d.ellipse([ex, gy + 78, ex + 42, gy + 132], fill=(255, 255, 255, 255))
        d.ellipse([ex + 16, gy + 96, ex + 40, gy + 128], fill=(30, 40, 160, 255))
    # pixel invader, left
    pattern = ["00100000100", "00010001000", "00111111100", "01101110110",
               "11111111111", "10111111101", "10100000101", "00011011000"]
    px, py, cell = 112, 382, 19
    for r_, row in enumerate(pattern):
        for c_, bit in enumerate(row):
            if bit == "1":
                d.rectangle([px + c_ * cell, py + r_ * cell,
                             px + (c_ + 1) * cell - 2, py + (r_ + 1) * cell - 2],
                            fill=(90, 255, 150, 255))
    # tetromino blocks, right
    blocks = [((0, 0), (0, 210, 255)), ((1, 0), (0, 210, 255)),
              ((2, 0), (0, 210, 255)), ((1, 1), (255, 205, 60)),
              ((1, 2), (255, 205, 60)), ((2, 2), (255, 90, 160)),
              ((3, 2), (255, 90, 160))]
    for (bx, by), col in blocks:
        x, y = 1246 + bx * 62, 428 + by * 62
        d.rounded_rectangle([x, y, x + 56, y + 56], 10, fill=col + (255,),
                            outline=(255, 255, 255, 200), width=3)
        d.rounded_rectangle([x + 8, y + 8, x + 30, y + 24], 6,
                            fill=(255, 255, 255, 110))
    # heart + star + bolt accents
    hx, hy = 520, 180
    d.ellipse([hx - 52, hy - 44, hx, hy + 10], fill=(255, 70, 110, 255))
    d.ellipse([hx, hy - 44, hx + 52, hy + 10], fill=(255, 70, 110, 255))
    d.polygon([(hx - 50, hy - 6), (hx + 50, hy - 6), (hx, hy + 66)],
              fill=(255, 70, 110, 255))
    d.polygon(star_pts(1085, 185, 58), fill=(255, 220, 90, 255),
              outline=(255, 255, 255, 220), width=4)
    d.polygon([(800, 118), (748, 212), (792, 212), (762, 292), (852, 186),
               (806, 186)], fill=(255, 200, 60, 255),
              outline=(255, 255, 255, 220), width=4)
    # joystick, bottom-left; dice, bottom-right
    d.polygon([(150, 800), (330, 800), (300, 720), (180, 720)],
              fill=(34, 30, 78, 255), outline=(120, 140, 255, 255), width=4)
    thick_line(d, [(240, 725), (240, 620)], (200, 215, 240, 255), 20)
    d.ellipse([192, 548, 288, 644], fill=(230, 40, 70, 255))
    d.ellipse([214, 566, 248, 596], fill=(255, 255, 255, 150))
    for i in range(3):
        d.ellipse([196 + i * 40, 758, 222 + i * 40, 784],
                  fill=cols[i] + (255,))
    die = Image.new("RGBA", (190, 190), (0, 0, 0, 0))
    dd = ImageDraw.Draw(die)
    dd.rounded_rectangle([4, 4, 186, 186], 34, fill=(238, 238, 244, 255),
                         outline=(120, 120, 150, 255), width=5)
    for dx, dy in [(48, 48), (142, 48), (95, 95), (48, 142), (142, 142)]:
        dd.ellipse([dx - 19, dy - 19, dx + 19, dy + 19],
                   fill=(30, 32, 60, 255))
    img = blend(img, ov)
    paste_rot(img, die, 1335, 745, 14)
    paste_rot(img, chip((150, 80, 255), "★"), 800, 790, 0)
    img = particles(img, rng, [(255, 220, 130), (140, 240, 255),
                               (255, 150, 210)], 170, 3.2)
    return finish(img, 144)


def croc_bg():
    rng = random.Random(155)
    img = gradient([(0, (4, 14, 26)), (0.45, (8, 34, 44)),
                    (0.72, (10, 46, 50)), (1, (4, 20, 26))])
    img = stars(img, rng, 190, 480)
    # moon + halo, top right
    img = glow(img, 1285, 175, 330, 250, (190, 235, 220), 105, 95)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse([1180, 70, 1390, 280], fill=(232, 244, 232, 255))
    for cx, cy, r in [(1245, 140, 26), (1320, 205, 18), (1285, 110, 13),
                      (1215, 215, 15)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(196, 216, 200, 255))
    img = blend(img, ov)
    img = beams(img, [[(1240, 240), (1340, 240), (1120, H), (760, H)]],
                color=(200, 240, 225), alpha=26, blur=40)
    # layered forest: far pines, mid pines, near bare trees
    for base_y, col, hmin, hmax, step in [
            (640, (16, 52, 56, 255), 190, 330, 74),
            (700, (10, 38, 44, 255), 240, 420, 96)]:
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        x = -30
        while x < W + 30:
            if 560 < x < 1040 and base_y == 700:
                x += step
                continue  # keep a misty clearing in the middle distance
            pine(d, x + rng.uniform(-14, 14), base_y, rng.uniform(hmin, hmax),
                 col)
            x += step * rng.uniform(0.75, 1.2)
        img = blend(img, ov)
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    bare_tree(d, 120, 760, -math.pi / 2, 210, 30, 6, (5, 16, 22, 255), rng)
    bare_tree(d, 300, 790, -math.pi / 2 + 0.14, 150, 20, 5, (6, 20, 26, 255),
              rng)
    bare_tree(d, 1505, 780, -math.pi / 2 - 0.1, 190, 26, 6, (5, 16, 22, 255),
              rng)
    # hanging moss strands
    for _ in range(40):
        x = rng.choice([rng.uniform(20, 420), rng.uniform(1180, 1580)])
        y = rng.uniform(300, 560)
        ln = rng.uniform(50, 150)
        pts = [(x + math.sin((yy) / 40.0) * 7, y + yy)
               for yy in range(0, int(ln), 14)]
        d.line(pts, fill=(60, 120, 96, 130), width=4)
    img = blend(img, ov)
    # mist bands
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y, a in [(600, 60), (665, 84), (735, 66)]:
        for _ in range(9):
            x = rng.uniform(0, W)
            rx = rng.uniform(200, 460)
            d.ellipse([x - rx, y - 26, x + rx, y + 26],
                      fill=(205, 238, 228, a))
    img = blend(img, ov, 30)
    # swamp water + moon reflection
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rectangle([0, 742, W, H], fill=(6, 34, 42, 235))
    for _ in range(110):
        y = rng.uniform(752, 892)
        spread = 60 + (y - 742) * 1.5
        x = 1285 + rng.uniform(-spread, spread)
        ln = rng.uniform(18, 90)
        d.line([x, y, x + ln, y], fill=(220, 246, 232, rng.randint(50, 150)),
               width=3)
    for _ in range(60):
        x, y = rng.uniform(0, W), rng.uniform(752, 892)
        ln = rng.uniform(24, 110)
        d.line([x, y, x + ln, y], fill=(120, 210, 200, rng.randint(26, 80)),
               width=3)
    # lily pads
    for _ in range(16):
        x = rng.choice([rng.uniform(40, 520), rng.uniform(1080, 1560)])
        y = rng.uniform(775, 885)
        r = rng.uniform(22, 48)
        d.pieslice([x - r, y - r * 0.42, x + r, y + r * 0.42], 24, 336,
                   fill=(18, 84, 62, 255))
    img = blend(img, ov, 1)
    # crocodile: ridged back + head breaking the surface, bottom centre-right
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    croc = (17, 54, 47, 255)
    for i in range(7):  # back ridges trailing left
        x = 640 + i * 52
        s = 20 + i * 4
        d.polygon([(x, 838), (x + s, 838 - s * 1.15), (x + s * 2, 838)],
                  fill=croc)
    d.polygon([(905, 842), (980, 786), (1130, 778), (1275, 812),
               (1310, 842)], fill=croc)  # head / snout
    d.polygon([(980, 786), (1040, 752), (1120, 752), (1150, 786)],
              fill=croc)  # skull
    for ex in (1032, 1102):  # eye bumps with glowing eyes
        d.ellipse([ex - 24, 736, ex + 24, 776], fill=croc)
        d.ellipse([ex - 9, 744, ex + 9, 762], fill=(255, 196, 70, 255))
        d.line([ex, 744, ex, 762], fill=(10, 10, 10, 255), width=4)
    d.ellipse([1252, 798, 1270, 812], fill=(4, 14, 14, 255))  # nostril
    for i in range(7):  # teeth along the jaw line
        tx = 1130 + i * 24
        d.polygon([(tx, 836), (tx + 13, 836), (tx + 6, 820)],
                   fill=(238, 240, 220, 255))
    d.line([(1000, 838), (1306, 838)], fill=(3, 12, 12, 255), width=5)
    d.line([(905, 842), (980, 786), (1040, 752), (1120, 752), (1150, 786),
            (1275, 812), (1310, 842)], fill=(120, 216, 196, 220), width=4)
    for i in range(7):
        x = 640 + i * 52
        s = 20 + i * 4
        d.line([(x, 838), (x + s, 838 - s * 1.15), (x + s * 2, 838)],
               fill=(110, 200, 182, 180), width=3)
    for i in range(4):  # ripples around it
        d.ellipse([880 - i * 56, 828 - i * 7, 1340 + i * 56, 862 + i * 9],
                  outline=(170, 230, 215, 110 - i * 22), width=3)
    img = blend(img, ov)
    img = glow(img, 1067, 752, 90, 44, (255, 190, 80), 60, 34)
    # reeds in the near corners
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(70):
        x = rng.choice([rng.uniform(-10, 300), rng.uniform(1300, 1610)])
        hgt = rng.uniform(130, 300)
        lean = rng.uniform(-36, 36)
        pts = [(x + lean * (t / hgt) ** 2, H - t) for t in range(0, int(hgt), 22)]
        d.line(pts, fill=(8, 42, 38, 255), width=6)
        if rng.random() < 0.3:
            tx, ty = pts[-1]
            d.ellipse([tx - 8, ty - 46, tx + 8, ty + 6], fill=(74, 48, 30, 255))
    img = blend(img, ov)
    # fireflies
    img = particles(img, rng, [(190, 255, 170), (255, 240, 160)], 90, 2.8,
                    y_range=(380, 820))
    return finish(img, 155)


SCENES = [
    ("home-bg.jpg", home_bg),
    ("rps-bg.jpg", rps_bg),
    ("runner-bg.jpg", runner_bg),
    ("uno-bg.jpg", uno_bg),
    ("tug-bg.jpg", tug_bg),
    ("math-bg.jpg", math_bg),
    ("water-bg.jpg", water_bg),
    ("xox-bg.jpg", xox_bg),
    ("four-bg.jpg", four_bg),
    ("memory-bg.jpg", memory_bg),
    ("dino-bg.jpg", dino_bg),
    ("cards-bg.jpg", cards_bg),
    ("minis-bg.jpg", minis_bg),
    ("croc-bg.jpg", croc_bg),
]


def main():
    for name, fn in SCENES:
        save(fn(), name)


if __name__ == "__main__":
    main()
