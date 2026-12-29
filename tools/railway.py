"""Hauptbahnhof'un demiryolu sahası: raylar sokağın 6,5 m altındadır; Rheinstraße ile Dornheimer Weg üstünden köprüyle geçer.
Kenarı şev ya da taş duvardır; js/world/railway.js çizer. Harita metreleri: x = doğu, z = güney."""
import math
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

LAND = 108438231                               # OSM: landuse=railway
DECKS = {"Rheinstraße": 627636411, "Dornheimer Weg": 467160192}
DEPTH = -6.5                                   # metre; ray tabanının sokağa göre kotu
KNOTS = ((-520, 0), (-420, DEPTH), (330, DEPTH), (470, 0))  # z ve kot; saha iki uçta zemine çıkar
YARD = unary_union([box(-1060, -530, -853, -366), box(-1060, -366, -800, 480)])  # doğudaki yük garı sokak kotundadır
BANK = 1.45                                    # şevin eğimi: yatay/dikey
WALL = .35                                     # metre; dik duvarın plandaki eni
BED, STEP = 2.4, 4                             # rayın iki yanında düz kalan yer; kenar noktalarının arası, metre
RAIL_Y, PLATFORM = .2, .76                     # rayın ve peronun ray tabanından yüksekliği
MAST_GAP, MAST_ROW, MAST_SIDE = 2.1, 48, 13    # direğin raya uzaklığı, sıraların ve sıradaki direklerin arası


def floor(z):
    """Ray tabanının kotu"""
    if z <= KNOTS[0][0] or z >= KNOTS[-1][0]: return 0.0
    (a, p), (b, q) = next(s for s in zip(KNOTS, KNOTS[1:]) if s[0][0] <= z <= s[1][0]); return p + (q - p) * (z - a) / (b - a)


def is_near(ring): return any(-1100 < x < -700 and -600 < z < 600 for x, z in ring)


def is_bay(p): return -1000 < p.centroid.x < -822 and -300 < p.centroid.y < 190


def _parts(g, kind="Polygon"): return [p for p in getattr(g, "geoms", [g]) if p.geom_type == kind and not p.is_empty]


def _beyond(deck):
    """Köprünün iki ucundan dışarı uzanan şerit: orada yol toprağın üstündedir"""
    c = list(deck.minimum_rotated_rectangle.exterior.coords)
    if math.dist(c[0], c[1]) < math.dist(c[1], c[2]): c = c[1:]
    (ax, az), (bx, bz) = c[0], c[1]; l = math.dist(c[0], c[1]); ux, uz = (bx - ax) / l * 40, (bz - az) / l * 40
    long = unary_union([affinity.translate(deck.minimum_rotated_rectangle, k * ux, k * uz) for k in (-1, 0, 1)]).convex_hull
    return long.buffer(1.2, join_style=2).difference(deck.buffer(1.3, join_style=2))


def outline(shape, rails, platforms, roads, solids):
    """Çukurun üst kenarı ve köprülerin tablası"""
    decks = {n: shape(i).buffer(0) for n, i in DECKS.items()}
    land = unary_union([shape(LAND).intersection(YARD), *[LineString(r).buffer(6).intersection(box(-880, 380, -780, 480)) for r in rails]]).buffer(3).buffer(-3)
    lines = unary_union([*[LineString(r).buffer(3) for r in rails], *[p.buffer(1) for p in platforms]]).intersection(YARD)
    solid = unary_union([roads, solids.buffer(1.5)]).difference(unary_union([lines, *decks.values()]))
    out = land.difference(unary_union([solid, *[_beyond(d) for d in decks.values()]])).buffer(-1).buffer(1)
    pit = next(p for p in _parts(out) if p.contains(Point(-900, 0)))
    return Polygon(pit.exterior).simplify(.1), decks


def bottom(pit, decks, rails, platforms):
    """Düz taban: kenarında şeve yer kalır; ray, peron ve köprü ayağı kenara yakınsa duvar dik iner"""
    flat = unary_union([pit.buffer(BANK * DEPTH), *[LineString(r).buffer(BED) for r in rails], *[p.buffer(.4) for p in platforms], *[d.buffer(2) for d in decks.values()]])
    ends = unary_union([box(-1100, KNOTS[-2][0], -700, 600), box(-1100, -600, -700, KNOTS[1][0])])
    return max(_parts(flat.union(pit.intersection(ends).buffer(-2)).intersection(pit.buffer(-WALL)).buffer(1).buffer(-1).intersection(pit.buffer(-WALL))), key=lambda p: p.area).simplify(.1)


def mesh(polygons, height):
    """Üçgenler: {v: [x, y, z, ...], i: [...]}"""
    ids, v, tri = {}, [], []
    for p in polygons:
        for t in shapely.constrained_delaunay_triangles(p).geoms:
            if t.area < .002: continue
            for x, z in t.exterior.coords[:3]:
                k = (round(x, 2), round(z, 2))
                if k not in ids: ids[k] = len(ids); v += [k[0], round(height(*k), 2), k[1]]
                tri.append(ids[k])
    return dict(v=v, i=tri)


def lowered(rail, pit):
    """Ray noktaları kotlarıyla: [x, y, z]; eğimin başladığı ve çukurun bittiği yere nokta eklenir"""
    ls = LineString(rail); cuts = [ls.project(Point(c)) for z, _ in KNOTS for g in _parts(ls.intersection(LineString([(-1300, z), (-600, z)])), "Point") for c in g.coords]
    at = sorted({0.0, ls.length, *cuts, *[ls.project(Point(p)) for p in rail]}); inside = pit.buffer(.3)
    pts = [ls.interpolate(s) for s in at]
    return [[round(p.x, 1), round((floor(p.y) if inside.contains(p) else 0) + RAIL_Y, 2), round(p.y, 1)] for p in pts]


def _spots(track, pit, z):
    """Doğu-batı doğrultusunda rayların arasındaki boşlukların ortaları"""
    row = LineString([(-1100, z), (-700, z)]).intersection(pit.buffer(-1)).difference(track.buffer(MAST_GAP))
    return sorted((p.interpolate(.5, normalized=True) if p.length < 6 else p.interpolate(2)).coords[0] for p in _parts(row, "LineString") if p.length > .3)


def masts(track, pit, keep):
    out = []
    for z in range(-400, 330, MAST_ROW):
        row = []
        for x, y in _spots(track, pit, z):
            if not keep.contains(Point(x, y)) and all(abs(x - q) > MAST_SIDE for q in row): row.append(x); out.append([round(x, 1), round(floor(y), 2), y])
    return out


def piers(track, pit, deck, width):
    """Köprünün ayakları: rayların arasında, yolun enince sıralı kısa duvarlar"""
    c = deck.minimum_rotated_rectangle.exterior.coords; long = max(zip(c, c[1:]), key=lambda s: math.dist(*s)); (ax, az), (bx, bz) = long; l = math.dist(*long); ux, uz = (bx - ax) / l, (bz - az) / l
    mid, out, n = deck.centroid, [], max(1, round(width / 6))
    for k in range(n):
        o = (k - (n - 1) / 2) * 6; a = Point(mid.x - uz * o, mid.y + ux * o)
        axis = LineString([(a.x - ux * l, a.y - uz * l), (a.x + ux * l, a.y + uz * l)]).intersection(deck).intersection(pit.buffer(-5)); row = []
        for part in _parts(axis.difference(track.buffer(1.9)), "LineString"):
            q = part.interpolate(.5, normalized=True)
            if part.length > .5 and all(q.distance(r) > 11 for r in row): row.append(q)
        for q in row:
            near = min(_parts(track, "LineString"), key=lambda g: g.distance(q)); s = near.project(q); u, v = near.interpolate(max(0, s - 2)), near.interpolate(s + 2); d = u.distance(v) or 1
            out.append([round(q.x, 1), round(q.y, 1), round((v.x - u.x) / d, 3), round((v.y - u.y) / d, 3)])
    return out


def settle(buildings, pit):
    """Peron çatıları tabana iner; sahanın üstünden geçen gar köprüsünün altı açık kalır"""
    out = []
    for b in buildings:
        body = Polygon(b["r"][0]); isOver = body.buffer(0).intersection(pit).area > body.area * .2
        if isOver and b["t"] == "train_station": out.append({**b, "m": -1.1})
        elif isOver and b["t"] == "roof": y = floor(body.centroid.y); out.append({**b, "h": round(b["h"] + y, 1), "m": round(b["m"] + y, 1)})
        else: out.append(b)
    return out


def posts(buildings, pit):
    """Peron çatılarının direkleri: çatının orta çizgisinde"""
    out = []
    for b in buildings:
        body = Polygon(b["r"][0]).buffer(0)
        if b["t"] != "roof" or (b.get("m") or 0) >= 0 or not pit.contains(body.centroid): continue
        x0, z0, x1, z1 = body.bounds
        for i in range(1, int((z1 - z0) // 9) + 1):
            cut = LineString([(x0 - 1, z0 + i * 9 - 4), (x1 + 1, z0 + i * 9 - 4)]).intersection(body)
            if not cut.is_empty: out.append([round(cut.centroid.x, 1), round(z0 + i * 9 - 4, 1), round(floor(z0) + PLATFORM, 2), b["m"]])
    return out


def data(pit, decks, base, rails, platforms, buildings, zone, solids):
    ring = lambda p: [[round(x, 2), round(z, 2)] for x, z in p.exterior.coords[:-1]]; lines = lambda g: _parts(shapely.line_merge(g) if g.geom_type == "MultiLineString" else g, "LineString")
    pts = lambda l: [[round(x, 2), round(z, 2)] for x, z in l.simplify(.15).coords]
    track = unary_union([LineString(r) for r in rails]).intersection(pit); all_decks = unary_union(list(decks.values()))
    edge = pit.exterior; base = base.segmentize(STEP); top = Polygon(pit.exterior).segmentize(STEP)
    height = lambda x, z: floor(z) if edge.distance(Point(x, z)) > .1 else 0 if zone.contains(Point(x, z)) else -.4
    bands = [p for (a, _), (b, _) in zip(KNOTS, KNOTS[1:]) for p in _parts(base.intersection(box(-1200, a, -600, b)))]
    halls = unary_union([Polygon(b["r"][0]).buffer(1) for b in buildings if b["t"] == "train_station"])
    rim = edge.difference(unary_union([all_decks.buffer(1.5), halls, solids.buffer(1.6)])).intersection(box(-1100, -470, -700, 400))
    near = decks["Rheinstraße"].buffer(26); over = lambda d: [pts(l) for l in lines(d.exterior.intersection(pit)) if l.length > 12]
    width = lambda d: d.area / max(math.dist(a, b) for a, b in zip(*(lambda c: (c, c[1:]))(list(d.minimum_rotated_rectangle.exterior.coords))))
    print("demiryolu", round(pit.area), "m²", len(rails), "ray", {n: [len(over(d)), round(width(d))] for n, d in decks.items()})
    return dict(hole=ring(pit.buffer(-.05)), floor=mesh(bands, height), bank=mesh(_parts(top.difference(base)), height), rails=[lowered(r, pit) for r in rails],
                platforms=[dict(r=ring(p), y=round(floor(p.centroid.y), 2)) for p in platforms], posts=posts(buildings, pit),
                masts=masts(track, base, unary_union([all_decks.buffer(4), halls, *[p.buffer(.6) for p in platforms]])), parapet=[pts(l) for l in lines(rim.intersection(near)) if l.length > 1], fence=[pts(l) for l in lines(rim.difference(near)) if l.length > 2],
                decks=[dict(name=n, r=ring(d), sides=over(d), piers=piers(track, pit, d, width(d) - 4)) for n, d in decks.items()])
