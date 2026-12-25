"""Durak direğinin dokusu: yabancı logo, reklam ve tarifeler silinir, yerine kendi çizimlerimiz gelir.
python tools/stop_sheet.py <build_stop.py klasörü>  ->  textures/stop.webp"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
RAW = Path(sys.argv[1]); SIZE = 2048; K = SIZE / 1600  # ölçüler 1600'lük taslaktan
WHITE, BLUE, INK, GOLD = (232, 232, 232), (49, 117, 160), (30, 40, 58), (232, 164, 18)


def font(size, bold=False):
    for name in (("DejaVuSans-Bold.ttf", "arialbd.ttf") if bold else ("DejaVuSans.ttf", "arial.ttf")):
        try: return ImageFont.truetype(name, round(size))
        except OSError: continue
    return ImageFont.load_default(round(size))


def box(x0, y0, x1, y1): return tuple(round(v * K) for v in (x0, y0, x1, y1))


def timetable(w, h, shift):
    im = Image.new("RGB", (w, h), (226, 228, 230)); d = ImageDraw.Draw(im); m = w * .07
    d.rectangle((0, 0, w, h * .11), fill=BLUE)
    f = font(h * .03)
    for i in range(17):
        y = h * (.15 + i * .048)
        if i % 2: d.rectangle((m * .6, y, w - m * .6, y + h * .044), fill=(212, 218, 224))
        d.text((m, y), f"{5 + i:02d}", font=font(h * .032, True), fill=INK)
        step = 15 if i in (0, 1, 15, 16) else 10
        for k in range(60 // step): d.text((m + w * (.17 + k * .12), y), f"{(shift + k * step) % 60:02d}", font=f, fill=INK)
    return im


def paste(sheet, im, area): sheet.paste(im.resize((area[2] - area[0], area[3] - area[1]), Image.LANCZOS), area[:2])


def stele():
    im = ImageOps.flip(Image.open(RAW / "stele.png").convert("RGB")).resize((SIZE, SIZE)); d = ImageDraw.Draw(im)
    for y in (962, 1058):  # logo şeridi
        d.rectangle(box(226, y, 502, y + 95), fill=WHITE); d.rectangle(box(226, y + 78, 502, y + 95), fill=GOLD)
        d.text((round(240 * K), round((y + 14) * K)), "Fahrplan", font=font(46 * K, True), fill=INK)
    d.rectangle(box(723, 828, 1388, 1556), fill=WHITE)  # ağ haritasının yeri: js/world/network.js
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
