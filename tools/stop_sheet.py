"""Durak direğinin dokusu: yabancı logo, reklam ve tarifeler silinir, yerine kendi çizimlerimiz gelir.
python tools/stop_sheet.py <build_stop.py klasörü>  ->  textures/stop.webp"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
RAW = Path(sys.argv[1]); SIZE = 2048; K = SIZE / 1600  # ölçüler 1600'lük taslaktan
WHITE, BLUE, INK, GOLD = (232, 232, 232), (49, 117, 160), (30, 40, 58), (232, 164, 18)
STOPS = ("Hauptbahnhof", "Berliner Allee", "Rhein-/Neckarstraße", "Luisenplatz", "Schloss")


def font(size, bold=False):
    for name in (("DejaVuSans-Bold.ttf", "arialbd.ttf") if bold else ("DejaVuSans.ttf", "arial.ttf")):
        try: return ImageFont.truetype(name, round(size))
        except OSError: continue
    return ImageFont.load_default(round(size))


def box(x0, y0, x1, y1): return tuple(round(v * K) for v in (x0, y0, x1, y1))


def timetable(w, h, shift):
    im = Image.new("RGB", (w, h), (226, 228, 230)); d = ImageDraw.Draw(im); m = w * .07
    d.rectangle((0, 0, w, h * .11), fill=BLUE); d.text((m, h * .015), "2", font=font(h * .08, True), fill="white"); d.text((m * 2.6, h * .03), "Hauptbahnhof – Schloss", font=font(h * .045), fill="white")
    f = font(h * .03)
    for i in range(17):
        y = h * (.15 + i * .048)
        if i % 2: d.rectangle((m * .6, y, w - m * .6, y + h * .044), fill=(212, 218, 224))
        d.text((m, y), f"{5 + i:02d}", font=font(h * .032, True), fill=INK)
        step = 15 if i in (0, 1, 15, 16) else 10
        for k in range(60 // step): d.text((m + w * (.17 + k * .12), y), f"{(shift + k * step) % 60:02d}", font=f, fill=INK)
    return im


def poster(w, h):
    """Hattın çizimi: beş durak ve sarı tramvay."""
    im = Image.new("RGB", (w, h), (222, 228, 232)); d = ImageDraw.Draw(im); m = w * .1
    d.rectangle((0, 0, w, h * .17), fill=BLUE); d.text((m, h * .035), "Linie 2", font=font(w * .15, True), fill="white"); d.text((m, h * .115), "Hauptbahnhof – Schloss", font=font(w * .058), fill="white")
    x = m * 1.4; y0, y1 = h * .25, h * .66
    d.line((x, y0, x, y1), fill=GOLD, width=round(w * .035))
    for i, name in enumerate(STOPS):
        y = y0 + (y1 - y0) * i / 4; r = w * .033
        d.ellipse((x - r, y - r, x + r, y + r), fill="white", outline=INK, width=round(r * .35)); d.text((x + w * .09, y - w * .036), name, font=font(w * .062, i in (0, 4)), fill=INK)
    t0, t1 = h * .77, h * .87
    d.rounded_rectangle((m, t0, w - m, t1), round(w * .05), fill=GOLD); d.rectangle((m * 1.5, t0 + h * .02, w - m * 1.5, t0 + h * .055), fill=INK)
    for k in range(5): d.rectangle((m * 1.5 + k * w * .16, t0 + h * .02, m * 1.5 + k * w * .16 + 5, t0 + h * .055), fill=GOLD)
    for k in (.38, .66): d.line((w * k, t0, w * k, t1), fill=INK, width=4)
    d.line((w * .5, t0, w * .44, t0 - h * .012, w * .5, t0 - h * .026, w * .56, t0 - h * .026), fill=INK, width=5)
    for k in (.2, .28, .47, .57, .74, .82): d.ellipse((w * k - 14, t1 - 12, w * k + 14, t1 + 16), fill=INK)
    d.rectangle((0, h * .885, w, h * .893), fill=(110, 118, 126)); d.rectangle((0, h * .93, w, h), fill=INK); d.text((m, h * .945), "Darmstadt", font=font(w * .07, True), fill="white")
    return im


def paste(sheet, im, area): sheet.paste(im.resize((area[2] - area[0], area[3] - area[1]), Image.LANCZOS), area[:2])


def stele():
    im = ImageOps.flip(Image.open(RAW / "stele.png").convert("RGB")).resize((SIZE, SIZE)); d = ImageDraw.Draw(im)
    for y in (962, 1058):  # logo şeridi
        d.rectangle(box(226, y, 502, y + 95), fill=WHITE); d.rectangle(box(226, y + 78, 502, y + 95), fill=GOLD)
        d.text((round(240 * K), round((y + 14) * K)), "Fahrplan", font=font(46 * K, True), fill=INK)
    for x in (723, 1056): paste(im, poster(900, 1970), box(x, 828, x + 332, 1556))
    for i in range(8):
        x, y = 1281 + (i % 2) * 122, 32 + (i // 2) * 175; paste(im, timetable(480, 690, i * 3 % 10).rotate(0 if i else 180), box(x, y, x + 121, y + 174))
    for i in range(4): paste(im, timetable(480, 690, i * 4 % 10).rotate(-90, expand=True), box(1413, 760 + i * 122, 1588, 760 + i * 122 + 121))
    return im


def flag():
    im = ImageOps.flip(Image.open(RAW / "flag.png").convert("RGB")).resize((SIZE, SIZE)); d = ImageDraw.Draw(im)
    d.rectangle(box(1206, 246, 1594, 928), fill=(226, 226, 226))  # tarife kutusundaki logo ve yazı
    return im


sheet = Image.new("RGB", (SIZE * 2, SIZE)); sheet.paste(stele(), (0, 0)); sheet.paste(flag(), (SIZE, 0))
ImageOps.flip(sheet.resize((2048, 1024), Image.LANCZOS)).save(ROOT / "textures/stop.webp", quality=84, method=6)
sheet.resize((1600, 800)).save(RAW / "check.png")
