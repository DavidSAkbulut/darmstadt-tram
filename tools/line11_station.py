"""Pfungstadt Bahnhof: Griesheim'daki gibi yan yana iki ray, her birinin sağında kendi peronu. İkisi de dönüş halkasından önce, kaldırılan demiryolunun yatağındadır."""
from shapely.geometry import LineString, Point
from shapely.ops import substring
import line11_track as tr

NAME = "Pfungstadt Bahnhof"
APART, EASE = 7.0, 30                          # iki rayın arası ve ikinci rayın ayrılıp birleştiği boy, metre
JOIN = -2464                                   # ikinci rayın halkadan önce birleştiği x
LONG, ISLAND = 48, 4.2                         # peronların boyu ve iki ray arasındaki peronun eni, metre
FIRST_X = -2426                                # kuzeydeki rayın peronunun ortası
SHOPS = {377921648: 4.9, 377921650: 4.5}       # garın batısındaki tek katlı süpermarketin iki kanadı: yükseklik, metre
# experimental/11'in kendisinin çizdiği yapılar: üç benzin istasyonunun saçakları ile marketleri (tankstelle.js) ve köşedeki büyük süpermarket (grossmarkt.js)
OWN = {179633691, 540073945, 92137254, 92137329, 1135973880, 539589168}
FUEL_HOUSE = 41241582                          # Walther-Rathenau-Straße'deki istasyonun marketinin üstündeki iki kat
FOUNTAIN = {377922352}                         # halkanın altında kalan küçük çeşme
LOOKS = {**{i: dict(c="#e9e8e3", s=4, h=h) for i, h in SHOPS.items()}, FUEL_HOUSE: dict(h=10.6, m=4.4)}


def _s_at(line, x):
    """Hattın Pfungstadt'taki doğu-batı kesiminde verilen x'in yeri"""
    return line.project(min((Point(p) for p in line.coords if p[1] > 7150), key=lambda p: abs(p.x - x)))


def second(out):
    """İkinci ray: gidiş rayından ayrılır, güneyinde ona paralel gider ve halkadan önce yeniden birleşir"""
    line = LineString(out); end = _s_at(line, JOIN); start = end - 2 * EASE - LONG - 4; run = tr.even(list(substring(line, start, end).coords)); size = len(run) - 1; pts = []
    for i, (x, z) in enumerate(run):
        (ax, az), (bx, bz) = run[max(0, i - 1)], run[min(size, i + 1)]; l = LineString([(ax, az), (bx, bz)]).length; s = i / size * (end - start)
        off = APART * tr.ease(min(s, end - start - s) / EASE); pts.append((x + (bz - az) / l * off, z - (bx - ax) / l * off))
    return pts


def centres(out, other):
    """İki peronun ortası: (kuzeydeki ray, güneydeki ray)"""
    a, b = LineString(out), LineString(other); p, q = a.interpolate(_s_at(a, FIRST_X)), b.interpolate(.5, normalized=True); return (p.x, p.y), (q.x, q.y)
