"""Haritada yazmayan bahçe önleri: evin sokağa bakan sınırına duvar, çit ya da taflan; her evin girişi açık kalır."""
import math, random
from shapely import clip_by_rect, prepare
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

SETBACK = .5  # metre; kaldırım kenarıyla duvar arası
NEAR = 20  # metre; bahçenin sahibi sayılan evin en büyük uzaklığı
REACH = 60  # metre; hatta uzaklık sınırı
GATE, SHORTEST, SIDE = 3.2, 5, 15  # giriş genişliği, en kısa cephe, komşu sınırının en uzun boyu
# (tür, yükseklik, bahçeye doğru kayma): sokak görüntülerindeki dört düzen
STYLES = ([("wall", 1.0, 0)], [("wall", .5, 0), ("fence", 1.5, .06)], [("wall", .5, 0), ("hedge", 1.9, .65)], [("hedge", 1.6, .3)])


def _lines(g): return [q for q in getattr(g, "geoms", [g]) if q.geom_type == "LineString" and q.length > .3]


def around(g, shape, room=2):
    """shape'in g çevresindeki parçası: büyük alanla tek tek kesişmek çok yavaştır"""
    x0, y0, x1, y1 = g.bounds; near = clip_by_rect(shape, x0 - room, y0 - room, x1 + room, y1 + room)
    return near if near.is_valid else near.buffer(0)


def _runs(front, homes, tree, street):
    """Sınır çizgisini evlere böler: (ev sırası, noktalar)"""
    runs = []
    for i in range(int(front.length) + 1):
        q = front.interpolate(i); k = int(tree.nearest(q)); a, b = nearest_points(q, homes[k]); d = q.distance(b)
        # Evle arasında kaldırım varsa burası yol kenarındaki yeşil şerittir, bahçe değil
        if d < 1 or d > NEAR or street.intersects(LineString([q.coords[0], b.coords[0]]).segmentize(1).buffer(.05).difference(q.buffer(.3))): k = -1
        if runs and runs[-1][0] == k: runs[-1][1].append(q.coords[0])
        else: runs.append((k, [q.coords[0]]))
    return [(k, pts) for k, pts in runs if k >= 0 and len(pts) > SHORTEST]


def _inward(pts, i, home):
    """Çizgiye dik, eve bakan birim yön"""
    (ax, az), (bx, bz) = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; l = math.dist((ax, az), (bx, bz)) or 1
    nx, nz = -(bz - az) / l, (bx - ax) / l; c = home.centroid
    return (nx, nz) if nx * (c.x - pts[i][0]) + nz * (c.y - pts[i][1]) > 0 else (-nx, -nz)


def fronts(homes, track, street, blocked, known):
    """{tür: [[yükseklik, noktalar]]}; known: haritada kayıtlı duvar ve çitler"""
    out = {k: [] for k in ("wall", "fence", "hedge")}; rnd = random.Random(17)
    homes = [h for h in homes if h.distance(track) < REACH]; tree = STRtree(homes); prepare(street)
    avoid = unary_union([blocked, LineString(track.coords).buffer(5) if track.geom_type == "LineString" else track.buffer(5), *(LineString(l).buffer(2.5) for l in known)]); prepare(avoid)
    edge = street.intersection(track.buffer(REACH)).buffer(1.6).buffer(SETBACK - 1.6).boundary.intersection(track.buffer(REACH - 2))
    def put(kind, h, g):
        if g.is_empty: return
        for part in _lines(g.difference(around(g, avoid))): out[kind].append([h, [[round(x, 2), round(z, 2)] for x, z in part.simplify(.08).coords]])
    count = 0
    for front in _lines(edge):
        for k, pts in _runs(front, homes, tree, street):
            home = homes[k]; line = LineString(pts); style = STYLES[int(home.centroid.x * 7 + home.centroid.y * 3) % len(STYLES)]; count += 1
            gate = line.interpolate(rnd.uniform(.25, .75), normalized=True); hole = gate.buffer(GATE / 2); nx, nz = _inward(pts, len(pts) // 2, home)
            for kind, h, off in style: put(kind, h, LineString([(x + nx * off, z + nz * off) for x, z in pts]).difference(hole))
            # Girişin iki yanındaki babalar
            for s in (-1, 1):
                a = line.interpolate(line.project(gate) + s * (GATE / 2 + .1)); b = line.interpolate(line.project(gate) + s * (GATE / 2 + .5)); put("wall", 1.35, LineString([a, b]))
            # Komşuyla sınır
            x, z = pts[-1]; nx, nz = _inward(pts, len(pts) - 1, home)
            side = LineString([(x + nx * .3, z + nz * .3), (x + nx * SIDE, z + nz * SIDE)]); side = side.difference(around(side, street))
            if first := _lines(side): put(*(("hedge", 1.5) if rnd.random() < .5 else ("fence", 1.3)), first[0])
    return out, count
