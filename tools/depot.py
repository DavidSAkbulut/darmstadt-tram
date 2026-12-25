"""Betriebshof Frankenstein: salon, salonun kapıları ve park eden tramvayların yerleri. Hat salona girmez, etrafından dolaşır."""
import math
from shapely.geometry import LineString, Point
from shapely.ops import substring, unary_union

HALL = 75084889
BAY = 40      # metre; salonda bundan uzun ray park yeridir
CLEAR = 3.3   # metre; park eden tramvayın ekseni ile geçilen ray ya da öteki tramvay arası
SLOT = 30     # metre; bir tramvayın yeri
LONG, LONG_COUNT = 46, 3  # metre ve adet; ST15 öbürlerinden uzundur, yeri önce ayrılır


def straight(line, a, b):
    """Parçanın düz olup olmadığı: ortası kirişten ne kadar ayrılıyor"""
    p, q = line.interpolate(a), line.interpolate(b); chord = LineString([p, q])
    return all(chord.distance(line.interpolate(a + (b - a) * k / 6)) < .12 for k in range(1, 6))


def pose(p, q):
    """[x, z, yönün x'i, yönün z'si]: tramvayın ortası ve burnunun baktığı yer"""
    n = math.dist(p, q); return [round(v, 2) for v in ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (q[0] - p[0]) / n, (q[1] - p[1]) / n)]


def park(yard, hall, taken, slot):
    """Açıkta slot metre düz ray bulunan yerler: [(duruş, kapladığı alan)]"""
    out = []
    for line in sorted(yard, key=lambda l: -l.length):
        s = 0
        if line.centroid.x < 316: continue  # açık park yeri salonun doğusundadır
        while s + slot < line.length:
            body = substring(line, s, s + slot)
            if straight(line, s, s + slot) and body.distance(hall) > 3 and body.centroid.y > 7240 and not any(t.intersects(body) for t in [*taken, *[t for _, t in out]]):
                p, q = body.coords[0], body.coords[-1]; out.append((pose(p, q) if p[1] > q[1] else pose(q, p), body.buffer(CLEAR))); s += slot + 2
            else: s += 3
    return out


def plan(hall, yard, passing):
    """yard: depo rayları; passing: yolcu tramvaylarının geçtiği çizgi. Salonun halkası, kapılar ve park yerleri."""
    inside, gates = [], []
    for line in yard:
        part = line.intersection(hall)
        if part.geom_type == "LineString" and part.length > BAY:
            a, b = part.coords[0], part.coords[-1]
            if a[1] < b[1]: a, b = b, a  # burun kuzeye, kapıya bakar
            inside.append((part.length, a, b))
        cuts = hall.exterior.intersection(line.buffer(.05))
        for g in getattr(cuts, "geoms", [cuts]):
            if not g.is_empty and all(math.dist((g.centroid.x, g.centroid.y), c) > 2.5 for c in gates): gates.append((g.centroid.x, g.centroid.y))
    taken = [passing.buffer(CLEAR)]
    long = park(yard, hall, taken, LONG)[:LONG_COUNT]; taken = [taken[0], *[t for _, t in long]]
    short = park(yard, hall, taken, SLOT)
    return dict(ring=[[round(x, 2), round(z, 2)] for x, z in hall.exterior.coords[:-1]], gates=[[round(x, 2), round(z, 2)] for x, z in gates],
                bays=[pose(a, b) for _, a, b in inside], parked=[p for p, _ in short][::2], long=[p for p, _ in long])


def apron(yard):
    """Rayların arasındaki asfalt"""
    return unary_union([l.buffer(7) for l in yard]).buffer(-2.5)
