import sys
from math import asin, cos, degrees, pi, sin, sqrt
from pathlib import Path

from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / "public"
fig = Image.open(sys.argv[1])
assert fig.size == (2508, 915)
navy = "#151042"
ink = "#120b27"
shadow = "#504984"
gray = "#99939d"
ivory = "#fffce2"
gold = "#ffca05"
w = "#ffffff"
blue = "#2241c6"
teal = "#00f9ec"
pink = "#e30066"


def start(s):
    global im, d, p, l, r, e
    im = Image.new("RGBA", (s, s))
    d = ImageDraw.Draw(im)
    p = d.polygon
    l = d.line
    r = d.rectangle
    e = d.ellipse


def sparkle(x, y, c=gold):
    l((x - 2, y, x + 2, y), navy)
    l((x, y - 3, x, y + 3), navy)
    l((x - 1, y, x + 1, y), c)
    l((x, y - 2, x, y + 2), c)
    d.point((x, y), w)


# Longitude and latitude outlines for the globe
land = Image.new("L", (360, 181))
mapdraw = ImageDraw.Draw(land)
for poly in [
    [
        (-168, 66),
        (-155, 72),
        (-124, 71),
        (-117, 66),
        (-103, 72),
        (-84, 71),
        (-93, 60),
        (-78, 53),
        (-73, 62),
        (-55, 52),
        (-63, 46),
        (-78, 35),
        (-82, 24),
        (-86, 31),
        (-98, 26),
        (-98, 17),
        (-85, 22),
        (-83, 12),
        (-76, 9),
        (-78, 6),
        (-91, 15),
        (-105, 21),
        (-115, 31),
        (-125, 42),
        (-123, 49),
        (-140, 60),
        (-155, 57),
        (-150, 63),
    ],
    [
        (-80, 10),
        (-68, 12),
        (-51, 4),
        (-48, 0),
        (-35, -6),
        (-40, -20),
        (-54, -33),
        (-66, -55),
        (-73, -52),
        (-73, -23),
        (-82, -6),
    ],
    [(-57, 60), (-74, 77), (-22, 84), (-15, 76), (-42, 60)],
    [
        (-17, 15),
        (-12, 29),
        (6, 37),
        (31, 31),
        (42, 12),
        (51, 11),
        (39, -6),
        (35, -25),
        (26, -35),
        (17, -33),
        (10, -12),
        (6, 4),
        (-10, 5),
    ],
    [
        (-10, 36),
        (-10, 44),
        (2, 46),
        (8, 54),
        (26, 60),
        (19, 58),
        (8, 59),
        (26, 71),
        (46, 67),
        (74, 72),
        (96, 78),
        (125, 73),
        (134, 68),
        (178, 68),
        (165, 56),
        (150, 60),
        (137, 44),
        (120, 39),
        (122, 23),
        (104, 15),
        (108, 2),
        (96, 10),
        (91, 22),
        (77, 7),
        (68, 23),
        (56, 25),
        (52, 15),
        (44, 13),
        (36, 33),
        (28, 42),
        (20, 38),
        (11, 45),
        (0, 40),
    ],
    [
        (112, -22),
        (130, -12),
        (137, -18),
        (143, -11),
        (153, -28),
        (146, -39),
        (130, -32),
        (115, -35),
    ],
    [(-8, 51), (-4, 58), (1, 52)],
    [(48, -14), (50, -17), (46, -26), (44, -19)],
    [(140, 43), (143, 42), (131, 31)],
    [(94, 5), (106, -6), (120, -9), (106, -9)],
    [(110, 4), (118, 7), (116, -3), (109, -3)],
    [(131, -1), (152, -6), (148, -11)],
]:
    mapdraw.polygon([(x + 180, 90 - y) for x, y in poly], fill=1)
frames = []
for i in range(60):
    start(64)

    def orbit(front):
        path = []
        for n in range(101):
            t = pi * (n / 100 + int(not front))
            path.append(
                (
                    round(31 + 30 * cos(t) + 3 * sin(t)),
                    round(32 - 13 * cos(t) + 6 * sin(t)),
                )
            )
        l(path, navy, 4)
        l(path, gold, 2)
        l([(x, y - 1) for x, y in path], "#fff0a0")

    orbit(False)
    e((9, 9, 53, 53), navy)
    for y in range(-21, 22):
        for x in range(-21, 22):
            xx = x / 21.4
            yy = -y / 21.4
            zz = 1 - xx * xx - yy * yy
            if zz <= 0:
                continue
            zz = sqrt(zz)
            lat = asin(yy)
            lon = asin(xx / cos(lat))
            lng = (degrees(lon) + 135 + 6 * i) % 360
            light = (
                zz * 0.62 - xx * 0.44 + yy * 0.43 + (0.075 if (x + y) % 2 else -0.075)
            )
            colors = (
                ["#055455", "#008753", "#0dc658", "#92eb31", "#e5ff55"]
                if land.getpixel((int(lng), int(90 - degrees(lat))))
                else ["#190b87", "#1e30d6", "#1265ff", "#00b9ff", "#80efff"]
            )
            col = colors[sum(light > t for t in (0, 0.26, 0.56, 0.81))]
            if yy < -0.95:
                col = w
            d.point((31 + x, 31 + y), col)
    orbit(True)
    sparkle(8, 15)
    sparkle(55, 46)
    sparkle(49, 6, teal)
    frames.append(im)
frames[0].save(out / "globe.png")
frames[0].save(
    out / "globe.gif",
    save_all=True,
    append_images=frames[1:],
    duration=140,
    loop=0,
    disposal=2,
    optimize=False,
)
start(64)
# Monitor, pedestal, keyboard and mouse
p([(10, 39), (44, 39), (51, 43), (51, 48), (10, 48)], shadow, ink)
r((12, 41, 43, 47), ivory, ink)
l((14, 46, 41, 46), gray)
p([(6, 6), (44, 6), (54, 12), (54, 37), (48, 42), (6, 42)], "#bbb7ae", ink)
p([(47, 10), (53, 13), (53, 36), (47, 40)], "#756e80")
r((5, 7, 47, 41), "#d8d2ba", ink)
l((6, 40, 6, 8, 46, 8), w)
l((46, 9, 46, 40, 8, 40), gray)
for x in [49, 51]:
    l((x, 16, x, 24), shadow)
r((9, 11, 43, 35), gray)
r((10, 12, 43, 35), ivory)
r((11, 13, 42, 34), ink)
r((12, 14, 41, 33), "#152a89")
r((13, 15, 40, 32), "#1089e6")
r((13, 15, 40, 17), "#2cd9fc")
r((13, 18, 40, 20), "#00b3f2")
p([(13, 29), (22, 18), (33, 29), (40, 21), (40, 32), (13, 32)], "#055666")
p([(19, 22), (22, 18), (26, 22), (23, 21), (21, 23)], w)
p([(13, 27), (22, 28), (39, 25), (40, 32), (13, 32)], "#4fc636")
l((13, 31, 40, 31), "#118547", 2)
for x, y in [(15, 16), (26, 22), (33, 15)]:
    r((x, y, x + 6, y + 6), navy, teal)
r((38, 37, 42, 38), ink)
l((39, 37, 41, 37), "#73ff04")
l((10, 37, 16, 37), gray)
p([(9, 49), (39, 49), (44, 56), (44, 58), (2, 58), (2, 55)], gray, ink)
p([(10, 49), (39, 49), (43, 55), (3, 55)], ivory, ink)
for y in range(50, 55, 2):
    for x in range(10 - (y - 50), 39, 3):
        l((x, y, x + 1, y), shadow)
l((14, 54, 30, 54), shadow)
l((51, 41, 57, 43, 57, 47, 53, 52), ink)
e((49, 51, 57, 57), ivory, ink)
l((54, 52, 54, 53), shadow)
p([(34, 26), (34, 43), (38, 39), (42, 47), (47, 44), (42, 37), (48, 37)], w, ink)
sparkle(58, 8)
sparkle(3, 34, teal)
im.save(out / "computer.png")
start(20)
for x, y in [(6, 0), (3, 2), (0, 4)]:
    p(
        [(x + 1, y), (x + 10, y), (x + 13, y + 3), (x + 13, y + 15), (x + 1, y + 15)],
        w,
        navy,
    )
    l((x + 10, y, x + 10, y + 3, x + 13, y + 3), navy)
    l((x + 2, y + 14, x + 12, y + 14, x + 12, y + 4), "#aca7fb")
r((3, 7, 8, 9), pink)
for y in [11, 13, 15, 17]:
    l((3, y, 10 if y < 17 else 7, y), blue)
im.save(out / "papers.png")
start(20)
p([(0, 5), (3, 2), (19, 2), (19, 14), (16, 17), (0, 17)], shadow, ink)
r((0, 5, 16, 17), navy, ink)
r((1, 6, 15, 13), gray)
r((2, 7, 14, 12), w)
r((3, 8, 13, 11), ink)
e((3, 8, 6, 11), w)
e((10, 8, 13, 11), w)
r((7, 8, 9, 11), pink)
r((3, 15, 13, 16), shadow)
l((4, 3, 17, 3), gray)
im.save(out / "tape.png")
start(20)
p([(1, 1), (15, 1), (18, 4), (18, 18), (1, 18)], blue, ink)
r((4, 1, 14, 8), gray, ink)
r((10, 2, 12, 6), ink)
r((4, 10, 15, 18), w, ink)
r((5, 11, 14, 12), pink)
l((6, 14, 13, 14), gray)
l((6, 16, 13, 16), gray)
im.save(out / "disk.png")
start(20)
r((3, 2, 17, 15), ivory, navy)
r((0, 5, 15, 18), w, ink)
r((2, 7, 13, 16), "#21baff")
e((3, 8, 6, 11), gold)
p([(2, 15), (6, 11), (8, 14), (11, 9), (13, 12), (13, 16), (2, 16)], "#008447")
sparkle(17, 4)
im.save(out / "photo.png")
# Extract figure rows, restore the original nearly-square aspect ratio of the source photos.
for name, x, y in [
    ("bird", 0, 0),
    ("burger", 0, 1),
    ("watch", 0, 2),
    ("lemons", 0, 3),
    ("car", 1, 0),
    ("husky", 1, 1),
    ("terrier", 1, 2),
    ("bridge", 1, 3),
]:
    strip = Image.new("RGB", (6 * 200, 200), "white")
    for j in range(6):
        sx = [2, 105, 209, 312, 416, 519, 633, 736, 840, 943, 1047, 1150][j + 6 * x] * 2
        sy = [3, 120, 233, 347][y] * 2
        crop = fig.crop((sx, sy, sx + 202, sy + [224, 219, 222, 221][y])).resize(
            (200, 200), Image.Resampling.LANCZOS
        )
        strip.paste(crop, (200 * j, 0))
    strip.save(out / (name + ".jpg"), quality=89, optimize=True)
