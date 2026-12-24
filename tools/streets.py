"""Harita yardımcıları: güzergâha oturan raylar, tünel rampaları, durak sundurmaları ve ışıklı araç şeritleri."""
import math
from shapely import prepare
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import substring, unary_union

LANE = 2.9            # şerit genişliği, metre
TUNNEL_DEPTH = 5.6    # Citytunnel yol kotu
NEAR = 1.6            # bu kadar yakın ray, güzergâhın kendisidir


def lines(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]


def switch(part, path):
    """Hattın sonunu güzergâha teğet bağlar: makas dili, ucun ilerisinde ana raya yatar. part'ın sonu güzergâha değer."""
    at = lambda g, d: (lambda p: (p.x, p.y))(g.interpolate(max(0, min(g.length, d))))
    unit = lambda p, q: (lambda n: ((q[0] - p[0]) / n, (q[1] - p[1]) / n))(math.dist(p, q) or 1)
    inner = min(12, part.length / 2); start = at(part, part.length - inner); out = unit(at(part, part.length - inner - 1), at(part, part.length - inner + 1))
    tip = path.project(Point(part.coords[-1])); lead = unit(at(part, part.length - 2), at(part, part.length)); rail = unit(at(path, tip - 1), at(path, tip + 1))
    dot = lead[0] * rail[0] + lead[1] * rail[1]; way = 1 if dot >= 0 else -1
    ahead = 4 + 10 * math.sqrt(max(0, 1 - dot * dot)); end = at(path, tip + way * ahead); into = unit(at(path, tip + way * (ahead - 1)), at(path, tip + way * (ahead + 1)))
    k = math.dist(start, end); n = max(8, round(k)); curve = []
    for i in range(n + 1):
        t = i / n; h = (2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, 3 * t**2 - 2 * t**3, t**3 - t**2)
        curve.append(tuple(h[0] * start[j] + h[1] * k * out[j] + h[2] * end[j] + h[3] * k * into[j] for j in (0, 1)))
    return list(substring(part, 0, part.length - inner).coords)[:-1] + curve


def rails_on_route(raw, route):
    """Tramvay yumuşatılmış çizgide gider; raylar da aynı çizgiden çizilir, ayrılan hatlar ona teğet bağlanır."""
    path = LineString(route); wide = path.buffer(NEAR); out = [route]
    for pts in raw:
        for part in lines(LineString(pts).difference(wide)):
            if part.length < 3: continue
            p = list(part.coords); touches = [path.distance(Point(p[e])) <= NEAR + .4 for e in (0, -1)]
            middle = part.length / 2
            # iki ucu da bağlanan kısa makas ortasından ikiye ayrılıp birleştirilir
            head = list(substring(part, 0, middle).coords); tail = list(substring(part, middle, part.length).coords)
            if touches[0]: head = switch(LineString(p[::-1]), path)[::-1]; head = list(substring(LineString(head), 0, LineString(head).project(Point(tail[0]))).coords)
            if touches[1]: tail = switch(LineString(p), path); tail = list(substring(LineString(tail), LineString(tail).project(Point(head[-1])), LineString(tail).length).coords)
            out.append(head + tail[1:])
    return out


def strip(a, b, width):
    """İki duvarın ortasından geçen eksen ve genişlik."""
    axis = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(a, b)]
    return axis, LineString(axis).buffer(width / 2, cap_style=2, join_style=2)


# OSM'deki istinat duvarlarından: (kuzey duvarı, güney duvarı), yokuşun başından tünel ağzına
RAMPS = [
    dict(axis=[(519.5, -59.0), (585.0, -72.7)], width=7.4),
    dict(axis=[(597.0, -207.6), (614.6, -128.0), (616.0, -122.6)], width=7.4),
]


def ramp_polygons(): return [LineString(r["axis"]).buffer(r["width"] / 2, cap_style=2, join_style=2) for r in RAMPS]


def depth_at(p, under):
    """Bir noktada yolun kotu: rampada iner, tünelde düz gider."""
    q = Point(p)
    for r in RAMPS:
        axis = LineString(r["axis"])
        if axis.distance(q) < r["width"] / 2:
            t = axis.project(q) / axis.length; return -TUNNEL_DEPTH * (t * t * (3 - 2 * t) * .35 + t * .65)
    return -TUNNEL_DEPTH if under.distance(q) < 5 else 0.0


def shelter(p, track):
    """Sundurmanın ortası, yönü, boyu ve eni; ön yüzü raya bakar."""
    r = list(p.minimum_rotated_rectangle.exterior.coords); a, b, c = r[0], r[1], r[2]
    if math.dist(a, b) < math.dist(b, c): a, b, c = b, c, r[3]
    l, w = math.dist(a, b), math.dist(b, c); ux, uz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    m = p.minimum_rotated_rectangle.centroid; near = track.interpolate(track.project(m))
    nx, nz = -uz, ux
    if (near.x - m.x) * nx + (near.y - m.y) * nz < 0: nx, nz = -nx, -nz
    return [round(v, 3) for v in (m.x, m.y, nx, nz, l, w)]


def build_lanes(arcs, zone, trackbed, under, smooth):
    """Bölgeye giren her yoldan başlayıp en düz devamı izleyen şeritler; böylece araç yolun ortasında bitmez."""
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    ang = lambda a, b: math.atan2(b[1] - a[1], b[0] - a[0])
    turn = lambda a, b: abs((ang(b["g"][0], b["g"][1]) - ang(a["g"][-2], a["g"][-1]) + math.pi) % (2 * math.pi) - math.pi)
    surface = trackbed
    def shared(a):
        l = LineString(a["g"]).intersection(surface)
        return any(x.length > 24 for x in lines(l)) and not a["deep"]
    prepare(zone); prepare(surface)
    good = [a for a in arcs if not shared(a)]
    start = {}
    for a in good: start.setdefault(key(a["g"][0]), []).append(a)
    ends = {}
    for a in good: ends.setdefault(key(a["g"][-1]), []).append(a)
    def walk(at, table, node, angle):
        """Zincirin bir ucunu bölge sınırına kadar en düz komşuyla uzatır."""
        chain, seen = [at], {abs(at["id"])}
        while len(chain) < 60 and zone.contains(Point(node(chain[-1]))):
            nxt = [b for b in table.get(key(node(chain[-1])), []) if abs(b["id"]) not in seen and angle(chain[-1], b) < 1.75]
            if not nxt:  # tramvayla paylaşılan kısa parça atlanır
                here = node(chain[-1]); nxt = [b for k, v in table.items() if math.dist(k, here) < 70 for b in v if abs(b["id"]) not in seen and angle(chain[-1], b) < 1.75]
            if not nxt: break
            chain.append(min(nxt, key=lambda b: angle(chain[-1], b))); seen.add(abs(chain[-1]["id"]))
        return chain
    out, used = [], set()
    for first in sorted(good, key=lambda a: -LineString(a["g"]).length):
        if first["id"] in used or not LineString(first["g"]).intersects(zone) or LineString(first["g"]).length < 18: continue
        before = walk(first, ends, lambda a: a["g"][0], lambda a, b: turn(b, a))[::-1]
        taken = {abs(a["id"]) for a in before}
        chain = before + [a for a in walk(first, start, lambda a: a["g"][-1], turn)[1:]]
        cut = next((i for i, a in enumerate(chain) if i >= len(before) and abs(a["id"]) in taken), len(chain)); chain = chain[:cut]
        used |= {a["id"] for a in chain}
        pts = []
        for a in chain:
            o = 0 if a["one"] and a["n"] == 1 else (a["n"] - 1) * LANE / 2 if a["one"] else LANE / 2
            ls = LineString(a["g"])
            for i in range(max(1, int(ls.length // 6)) + 1):
                s = min(ls.length - .01, i * 6); p, q = ls.interpolate(s), ls.interpolate(min(ls.length, s + .5)); L = math.dist((p.x, p.y), (q.x, q.y)) or 1
                pts.append((p.x - (q.y - p.y) / L * o, p.y + (q.x - p.x) / L * o))
        if len(pts) < 4: continue
        parts = lines(LineString(pts).intersection(zone))
        if not parts: continue
        line = max(parts, key=lambda l: l.length)
        if line.length < 160: continue
        q = smooth(list(line.coords), 4.0)
        if any(math.dist(q[0], o["p"][0]) < 4 and math.dist(q[-1], o["p"][-1]) < 4 and abs(line.length - o["l"]) < 8 for o in out): continue
        out.append(dict(l=line.length, p=q, y=[depth_at(p, under) for p in q], last=chain[-1]["id"]))
    return out


def spans(line, y, area, step=1.5):
    """Şeridin bir alanın içinde kaldığı aralıklar (yalnız yeryüzünde)."""
    out, on = [], False
    for i in range(int(line.length // step)):
        s = i * step; deep = y[min(len(y) - 1, int(s / line.length * (len(y) - 1)))] < -.6
        inside = not deep and area.contains(line.interpolate(s))
        if inside and not on: out.append([s, s])
        if inside: out[-1][1] = s
        on = inside
    return out


def traffic_net(lanes, trackbed, solid):
    """Kavşaklar ve durma çizgileri. Her şerit için [durma, çıkış, kavşak, faz, raydan geçer mi, direk x, z]."""
    hits = []; near_track = trackbed.buffer(.5); [prepare(g) for g in (trackbed, solid, near_track)]
    for i, lane in enumerate(lanes):
        line = LineString(lane["p"])
        for a, b in spans(line, lane["y"], trackbed): hits.append(dict(l=i, a=a, b=b, tram=True, p=line.interpolate((a + b) / 2), track=[line.interpolate(a + (b - a) * k / 3) for k in range(4)]))
        for j, other in enumerate(lanes):
            if i == j: continue
            o = LineString(other["p"]); cross = line.intersection(o)
            for q in ([cross] if cross.geom_type == "Point" else [g for g in getattr(cross, "geoms", []) if g.geom_type == "Point"]):
                s, t = line.project(q), o.project(q)
                u, v = heading(line, s), heading(o, t); sin = abs(math.sin(u - v))
                deep = min(lane["y"][nearest(lane["p"], q)], other["y"][nearest(other["p"], q)]) < -.6
                if sin > .5 and not deep: hits.append(dict(l=i, a=s - 2.5, b=s + 2.5, tram=False, p=q))
    nodes = []
    for h in sorted(hits, key=lambda h: not h["tram"]):
        n = next((n for n in nodes if math.dist(n["c"], (h["p"].x, h["p"].y)) < 26), None)
        if not n: n = dict(c=(h["p"].x, h["p"].y), hits=[]); nodes.append(n)
        n["hits"].append(h)
    for i, lane in enumerate(lanes):
        line = LineString(lane["p"]); lane["x"] = []; last = -99
        mine = []
        for k, n in enumerate(nodes):
            mh = [h for h in n["hits"] if h["l"] == i]
            if mh: mine.append((min(h["a"] for h in mh), max(h["b"] for h in mh), k, any(h["tram"] for h in mh)))
        for a, b, k, tram in sorted(mine):
            stop = max(last + 1, a - 5.5)
            if stop < 14 or b - a > 90: continue
            ref = nodes[k].setdefault("ref", heading(line, a)); phase = 1 if abs(math.sin(heading(line, a) - ref)) > .7 else 0
            p, u = line.interpolate(stop), heading(line, stop); post = None
            for off in (2.6, 3.4, 4.4, 5.6, -2.6, -3.6):
                c = Point(p.x - math.sin(u) * off, p.y + math.cos(u) * off)
                if not near_track.contains(c) and not solid.contains(c): post = c; break
            q = post or p
            lane["x"].append([round(stop, 1), round(b + 4, 1), k, phase, int(tram), round(q.x, 1), round(q.y, 1)]); last = b
    # üçüncü alan: tramvayın bu kavşakta araç yolunu kestiği noktalar
    return [[round(n["c"][0], 1), round(n["c"][1], 1), [[round(q.x, 1), round(q.y, 1)] for h in n["hits"] for q in h.get("track", [])]] for n in nodes]


def heading(line, s):
    a, b = line.interpolate(max(0, s - 1.5)), line.interpolate(min(line.length, s + 1.5)); return math.atan2(b.y - a.y, b.x - a.x)


def nearest(pts, q): return min(range(len(pts)), key=lambda i: math.dist(pts[i], (q.x, q.y)))


def kerbs(road, avoid):
    """Yolun kenar çizgileri; ray ve rampa üzerinde kaldırım taşı olmaz."""
    edge = unary_union([LineString(r.coords) for p in road for r in (p.exterior, *p.interiors)]).difference(avoid)
    from shapely.ops import linemerge
    edge = linemerge(edge) if edge.geom_type != "LineString" else edge
    return [[[round(x, 2), round(z, 2)] for x, z in l.simplify(.05).coords] for l in lines(edge) if l.length > 2]


def setback(p, steps):
    """Mansart çatı için içeri çekilen halkalar: [(içeri, yukarı)]."""
    out = []
    for inward, up in steps:
        q = p.buffer(-inward, join_style=2)
        q = max(q.geoms, key=lambda g: g.area) if isinstance(q, MultiPolygon) else q
        if q.is_empty: break
        out.append([[round(x, 2), round(z, 2)] for x, z in q.exterior.coords[:-1]] + [[round(up, 2)]])
    return out
