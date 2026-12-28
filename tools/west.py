"""Griesheim kolu: Hauptbahnhof'un batısındaki koridor. Tramvay iki otoyolun üstünden, iki yolun altından geçer; bunların kesitleri de burada hesaplanır."""
import math
from itertools import groupby
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union

EDGE = -1330                                  # bunun batısı Griesheim koludur (metre, doğu = +)
CORRIDOR = box(-7000, -3000, EDGE, 9000)
FRAME = box(-6390, -100, EDGE + 10, 1600)       # haritaya giren kısım
PAVED = box(-6130, 1160, -5398, 1345)          # Wagenhalle'den son durağın halkasına kadar ray taş döşelidir (uydu görüntüsü)
RING = {388167481, 388167480, 479042626, 1545397074, 388167482}  # Platz Bar-le-Duc halkası: tek yönlü, yönü OSM'de yazmaz
BALLAST = CORRIDOR.difference(PAVED)
BELT = (CORRIDOR, 12, .55)                     # bahçe ağaçları: alan, karelaj (m), dolu kare oranı
WAGENHALLE = 20470058

# Köprüler. deck: OSM'de köprünün alanı; ref/name: köprüdeki ya da altındaki yolun adı; reach: çevresinde kurulan şehir, metre
UNDER, OVER = -6.6, 7.4                        # yolun tramvaya göre kotu, metre
FLAT, RISE = 6, 150                            # köprünün dışında düz kalan ve zemine inen boy, metre
BANK = 1.45                                    # şevin eğimi: yatay/dikey
STEP = 4
TAPER = 1.6                                    # metre; eteğin bir kesitten ötekine değişimi
EDGE_STRIP = 1.6                               # dış şeridin yanındaki banket, metre
LANE = 3.6
CROSSINGS = [
    dict(name="A 5", deck=746522700, y=UNDER, reach=250, fast=1, picks=lambda t: t.get("ref") == "A 5" and t.get("highway") == "motorway"),
    dict(name="A 67", deck=746522704, y=UNDER, reach=250, fast=1, picks=lambda t: t.get("ref") == "A 67" and t.get("highway") == "motorway"),
    dict(name="A 672", deck=746522706, y=OVER, reach=200, fast=1, joins=1, picks=lambda t: t.get("ref") == "A 672" and t.get("highway") == "motorway"),
    dict(name="Auffahrt", deck=1545693382, y=OVER, reach=0, fast=0, ids={4217012, 27420511, 27420512, 1378177692}),
    dict(name="Eifelring", deck=746522709, y=OVER, reach=200, fast=0, two_way=1, picks=lambda t: t.get("name") == "Eifelring" and t.get("highway") == "secondary"),
]
FOOTBRIDGES = {746522708}                      # Eifelring'in yanındaki yaya köprüsü aynı tablanın üstündedir


def is_mine(c, w): return w["id"] in c["ids"] if "ids" in c else c["picks"](w.get("tags", {})) if "highway" in w.get("tags", {}) else False


def reach_zones(shape): return [shape(c["deck"]).centroid.buffer(c["reach"]) for c in CROSSINGS if c["reach"]]


def _ease(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)


def _merged(ways, line):
    g = linemerge([LineString(line(w)) for w in ways]); return list(getattr(g, "geoms", [g]))


def _carriageways(c, ways, line, deck):
    """Köprüden geçen yön şeritleri: [(eksen, şerit sayısı)]; eksen gidiş yönündedir"""
    mine = [w for w in ways if is_mine(c, w)]; through = [w for w in mine if LineString(line(w)).distance(deck) < 1.5]
    out = []
    for seed in through:
        if any(g.distance(Point(LineString(line(seed)).interpolate(.5, normalized=True))) < .5 for g, _ in out): continue
        path = line(seed); lanes = int(float(seed["tags"].get("lanes", 1))); rest = [w for w in mine if w["id"] != seed["id"]]
        for at_end in (True, False):
            while True:
                tip = path[-1] if at_end else path[0]
                nxt = next((w for w in rest if math.dist(line(w)[0 if at_end else -1], tip) < .5), None)
                if not nxt: break
                rest.remove(nxt); g = line(nxt); path = path + g[1:] if at_end else g[:-1] + path
        out.append((LineString(path), lanes))
    return out


def _axis(roads, zone, smooth):
    """İki yönün orta çizgisi: [(x, z, yarı en)]"""
    (a, n), *other = roads; a = LineString(smooth(list(a.coords), 2.0)); out = []
    for i in range(int(a.length // STEP) + 1):
        p = a.interpolate(i * STEP)
        if not zone.contains(p): continue
        if not other: out.append((p.x, p.y, n * LANE / 2 + EDGE_STRIP)); continue
        b, m = other[0]; q = b.interpolate(b.project(p)); d = p.distance(q)
        if d > 45: continue
        # iki yönün dış kenarlarının ortası
        ux, uz = (q.x - p.x) / max(d, .1), (q.y - p.y) / max(d, .1); lo, hi = -n * LANE / 2, d + m * LANE / 2; mid = (lo + hi) / 2
        out.append((p.x + ux * mid, p.y + uz * mid, (hi - lo) / 2 + EDGE_STRIP))
    return out


def _foot(edge, n, want, keep):
    """Şevin eteği: raya ve yola girmeden önce biter"""
    if want <= .05: return .05
    ray = LineString([edge, (edge[0] + n[0] * (want + 1), edge[1] + n[1] * (want + 1))]).intersection(keep)
    return want if ray.is_empty else max(.05, min(want, Point(edge).distance(ray) - .6))


def _even(feet):
    """Etek boyu komşu kesitlerde en çok TAPER kadar değişir; yola gelince birden kesilip diş diş olmaz"""
    out = list(feet)
    for order in (range(1, len(out)), range(len(out) - 2, -1, -1)):
        for i in order: out[i] = min(out[i], out[i - 1 if order.step > 0 else i + 1] + TAPER)
    return out


def sections(c, ways, line, shape, zone, keep, rails, smooth):
    """Yolun enine kesitleri: [[x, z, kot, sağa birim x, z, yarı en, sol etek, sağ etek, köprüde mi]] ve yön şeritleri"""
    deck = shape(c["deck"]).buffer(.5); roads = _carriageways(c, ways, line, deck); axis = _axis(roads, zone, smooth); out = []
    centre = LineString(smooth([p[:2] for p in axis], 2.0)); n = int(centre.length // STEP)
    for i in range(n + 1):
        p, a, b = (centre.interpolate(max(0, min(centre.length, i * STEP + d))) for d in (0, -1, 1)); l = a.distance(b)
        rx, rz = -(b.y - a.y) / l, (b.x - a.x) / l; hw = min(axis, key=lambda q: math.dist(q[:2], (p.x, p.y)))[2]
        far = p.distance(deck); y = c["y"] * _ease(1 - (far - FLAT) / RISE)
        if abs(y) < .06: continue
        across = LineString([(p.x - rx * hw, p.y - rz * hw), (p.x + rx * hw, p.y + rz * hw)])
        is_open = far < .1 or c["y"] > 0 and across.distance(rails) < 1  # verev köprüde tabla rayın bittiği yere kadar sürer
        blocked = keep if c["y"] > 0 else Polygon()
        feet = [_foot((p.x + s * rx * hw, p.y + s * rz * hw), (s * rx, s * rz), abs(y) * BANK, blocked) for s in (-1, 1)]
        out.append([round(v, 2) for v in (p.x, p.y, y, rx, rz, hw, *feet)] + [int(is_open)])
    left, right = (_even([r[k] for r in out]) for k in (6, 7))
    return [[*r[:6], round(a, 2), round(b, 2), r[8]] for r, a, b in zip(out, left, right)], roads


def region(rows, is_ground):
    """Kesitlerin kapladığı alan; is_ground: yalnız toprağa oturan kısım"""
    out = []
    for p, q in zip(rows, rows[1:]):
        if is_ground and (p[8] or q[8]): continue
        ring = [(r[0] + s * r[3] * (r[5] + r[6 if s < 0 else 7]), r[1] + s * r[4] * (r[5] + r[6 if s < 0 else 7])) for r, s in ((p, -1), (p, 1), (q, 1), (q, -1))]
        out.append(Polygon(ring).buffer(.02))
    return unary_union(out)


def _piers(c, rows, keep):
    """Ayaklar: üst köprüde raya ve yola değmeyen yerlerde, alt köprüde orta refüjde"""
    spots = []
    for r in (r for r in rows if r[8]):
        offs = (0,) if c["y"] < 0 else (-r[5] * .55, r[5] * .55)
        ps = [(r[0] + r[3] * o, r[1] + r[4] * o) for o in offs]
        if all(math.dist(p, q[:2]) > 13 for p in ps[:1] for q in spots[::len(offs)]) and (c["y"] < 0 or not any(keep.buffer(.9).contains(Point(p)) for p in ps)):
            spots += [[round(p[0], 2), round(p[1], 2), r[3], r[4]] for p in ps]
    return spots


def lanes_of(c, rows, roads, zone, plain, smooth):
    """Köprüdeki yolun araçları: her yönde en çok iki şerit, kotuyla birlikte"""
    if c.get("joins"): zone = zone.difference(plain)  # otoyol caddeye karıştığı yerde biter; oradan sonrası caddenin şerididir
    out = []; at = [(r[0], r[1], r[2]) for r in rows]; reach = max(r[5] for r in rows) + 2
    for road, n in roads:
        offs = [LANE / 2] if c.get("two_way") else [(k - (n - 1) / 2) * LANE for k in (range(n) if n < 3 else (0, n - 2))]
        runs = [(road, o) for o in offs] + ([(LineString(road.coords[::-1]), o) for o in offs] if c.get("two_way") else [])
        for g, o in runs:
            pts = smooth(list(g.coords), 3.0); mv = []
            for i, p in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; l = math.dist(a, b) or 1; q = (p[0] - (b[1] - a[1]) / l * o, p[1] + (b[0] - a[0]) / l * o)
                mv.append(q if zone.contains(Point(q)) else None)
            mv = max((list(run) for ok, run in groupby(mv, key=bool) if ok), key=len, default=[])  # haritada kalan en uzun kesintisiz parça
            if len(mv) < 30: continue
            def height(q):
                near = min(at, key=lambda r: math.dist(r[:2], q)); return near[2] if math.dist(near[:2], q) < reach + STEP else 0.0
            out.append(dict(p=[[round(x, 1), round(z, 1)] for x, z in mv], x=[], y=[round(height(q), 2) for q in mv], **(dict(fast=1) if c["fast"] else {})))
    return out


def grades(ways, line, shape, zone, keep, rails, plain, smooth):
    """({ad: çizim verisi}, zeminden oyulan alan, toprağın yükseldiği alan, üst köprülerin tablası, araç şeritleri)"""
    out, dug, raised, decks, lanes = [], [], [], [], []
    for c in CROSSINGS:
        rows, roads = sections(c, ways, line, shape, zone, keep, rails, smooth); deck = shape(c["deck"]).buffer(.5); print("köprü", c["name"], len(rows), [(round(g.length), n) for g, n in roads], sum(r[8] for r in rows))
        body = region(rows, c["y"] > 0)
        if c["y"] < 0:
            dug.append(body.difference(deck)); inside = deck.intersection(body.buffer(.5))
            edge = [[round(x, 2), round(z, 2)] for x, z in max(getattr(inside, "geoms", [inside]), key=lambda g: g.area).exterior.coords[:-1]]
        else: raised.append(body); decks.append(deck.union(region([r for r in rows if r[8]], False))); edge = []
        out.append(dict(name=c["name"], rows=rows, piers=_piers(c, rows, keep), deck=edge)); lanes += lanes_of(c, rows, roads, zone, plain, smooth)
    return out, unary_union(dug), unary_union(raised), unary_union(decks), lanes
