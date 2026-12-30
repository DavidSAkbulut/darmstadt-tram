"""Linie 11'in kurgusal kolu: Katharinenstraße'den Pfungstadt Bahnhof'a çift ray, duraklar ve dönüş halkası. Ölçüler oyun metresidir: x doğu, z güney.
Reuterallee'den Pfungstädter Straße'nin sonuna kadar iki ray iki kaldırımın yanındadır, arabalar ortadan gider; Eberstädter Straße'de ikisi de caddenin güney kenarındadır.
Pfungstadt'ta kaldırılan demiryolunun yatağından istasyona girer ve otobüs garının çevresinden döner."""
import math
from shapely.geometry import LineString, Point
from shapely.ops import substring

SOFT = 9                                       # yumuşatma penceresinin yarısı, metre
JUNCTION = [(166, 5305.8), (158, 5305.9), (146, 5306.3), (136, 5307.1), (127, 5308.5), (118, 5310.9), (109.5, 5314.6), (101.7, 5319.3), (94, 5326.4), (88.6, 5333), (85, 5339.5), (75, 5358), (55.7, 5395.9)]  # kaldırılan dönel kavşaktan Reuterallee'nin ortasına
REUTER = [377754726, 1077577409, 337256407, 138130739, 42591724, 42591626]
RATHENAU = [9267622]
PFUNGST = [78058108, 4540860, 986561928, 401478326, 4540862, 1308430654, 853981334, 853981333, 55678534, 1417960566, 34898562, 1135973875, 385667215, 1315185799, 1315185801, 1126392258,
           385667217, 385667218, 385959275, 1315185803, 1315185804, 30167911, 1137716986, 385676641, 138130470]
EBERST = [34898561, 1126390247, 1137716983, 1126390246, 1126390245, 1126390249, 1126390243, 1126390244, 30636828, 1126390235, 1126390238, 1126390234, 24334966]
CITY = [377942231, 377942233, 1126390231, 150959714, 1124894269, 1124894268, 1124894267, 140649292, 140649293]
# Yol ekseninden rayların ortasına uzaklık: (yol boyu x, uzaklık). Şehirde ray çifti caddeyi ortalar, sonra güney kenarına geçer.
ASIDE = [(-505, 0), (-1440, 0), (-1496, 9.2), (-1500, 9.2)]
# İki rayın ortaya uzaklığı: şehirde her ray kendi kaldırımının yanındadır, arabalar aradadır. Demiryolu köprüsünün altı dardır: iki ray iki şerittedir.
SPREAD = [(-1060, 4.5), (-1095, 1.5), (-1158, 1.5), (-1192, 4.5), (-1440, 4.5), (-1496, 1.5)]
FIELD = [(-1561, 8.6), (-1672, 8.6), (-1694, 10.7), (-1742, 10.7), (-1764, 8.6), (-2050, 8.6), (-2072, 9.4), (-2126, 9.4)]  # Eberstädter Straße'nin tarla kenarı; duraklarda peron cadde ile ray arasına sığar
# Walther-Rathenau-Straße'nin güney ucunda iki ray da araba şeritlerinin dışından döner: gidiş batıdaki, dönüş doğudaki kaldırımın yanından
INNER, INNER_ROAD = [(-480, 6130), (-480, 6150)], [(-531.2, 6206.8), (-489.1, 6197.1)]
OUTER, CORNER_R = [(-469.6, 6140), (-465, 6168)], 26
BEND = (-1538, 6453)                          # arıtma tesisinin kulübesinden uzak durur
RAILWAY = 25891022                             # Pfungstadtbahn'ın hattı: tramvay bunun yatağını kullanır
FIELD_END, CROSS_R = 7140, 60                  # tarla kenarının bittiği z ve eski demiryolu yatağına giriş virajının yarıçapı
PART = -2262                                   # gidiş ve dönüş raylarının ayrıldığı x
TURN = -2466                                   # halkanın yarım dairesinin başladığı x
ROADSIDE = 7.6                                 # dönüş rayının Eberstädter Straße'nin eksenine uzaklığı
MEADOW, MEET = -2338, -2285                    # dönüş rayının caddeden ayrıldığı ve gidiş rayının yanına vardığı x
MEADOW_R = 45


def _chain(ids, ways, start):
    """Yol parçalarını uç uca ekler; start: ilk parçanın başladığı yer"""
    out = [start]
    for i in ids:
        g = ways[i]; g = g if math.dist(g[0], out[-1]) <= math.dist(g[-1], out[-1]) else g[::-1]
        out += [p for p in g if math.dist(p, out[-1]) > .5]
    return out


def _lerp(table, x):
    if x >= table[0][0]: return table[0][1]
    for (a, p), (b, q) in zip(table, table[1:]):
        if b <= x: return p + (q - p) * (x - a) / (b - a)
    return table[-1][1]


def ease(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)


def spread(x):
    """Rayın çiftin ortasına uzaklığı; geçişler yumuşaktır"""
    if x >= SPREAD[0][0]: return SPREAD[0][1]
    return next((p + (q - p) * ease((a - x) / (a - b)) for (a, p), (b, q) in zip(SPREAD, SPREAD[1:]) if b <= x), SPREAD[-1][1])


def even(pts, step=1.0):
    ls = LineString(pts); n = max(2, round(ls.length / step)); return [ls.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)]


def soften(pts, half=SOFT, rounds=3):
    """Uçları yerinde kalan kayan ortalama"""
    p = even(pts)
    for _ in range(rounds):
        q = []
        for i in range(len(p)):
            r = min(half, i, len(p) - 1 - i); s = p[i - r:i + r + 1]; q.append((sum(a[0] for a in s) / len(s), sum(a[1] for a in s) / len(s)))
        p = q
    return p


def beside(pts, off):
    """Çizginin sağındaki paralel; off sayı ya da x'in işlevi"""
    p, out = even(pts, 2.0), []
    for i, (x, z) in enumerate(p):
        a, b = p[max(0, i - 2)], p[min(len(p) - 1, i + 2)]; l = math.dist(a, b); o = off(x) if callable(off) else off
        out.append((x - (b[1] - a[1]) / l * o, z + (b[0] - a[0]) / l * o))
    return out


def fillet(pts):
    """Köşeleri verilen yarıçapla yuvarlar. pts: (x, z) ya da (x, z, yarıçap)"""
    out = [pts[0][:2]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        if len(b) < 3: out.append(b[:2]); continue
        u, v = ((p[0] - b[0], p[1] - b[1]) for p in (a, c)); lu, lv = math.hypot(*u), math.hypot(*v); u, v = (u[0] / lu, u[1] / lu), (v[0] / lv, v[1] / lv)
        half = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1]))) / 2; t = b[2] / math.tan(half); h = b[2] / math.sin(half)
        if t > min(lu, lv): raise ValueError(f"köşe sığmıyor: {b}, {t:.1f} > {min(lu, lv):.1f}")
        m = (u[0] + v[0], u[1] + v[1]); k = math.hypot(*m); o = (b[0] + m[0] / k * h, b[1] + m[1] / k * h)
        p, q = (b[0] + u[0] * t, b[1] + u[1] * t), (b[0] + v[0] * t, b[1] + v[1] * t); s, e = (math.atan2(w[1] - o[1], w[0] - o[0]) for w in (p, q)); d = (e - s + math.pi) % (2 * math.pi) - math.pi
        n = max(3, round(abs(d) * b[2])); out += [(o[0] + b[2] * math.cos(s + d * i / n), o[1] + b[2] * math.sin(s + d * i / n)) for i in range(n + 1)]
    return out + [pts[-1][:2]]


def middle(ways):
    """Çift hattın orta çizgisi: kavşaktan Pfungstadt'taki cadde ortasına; ways: {kimlik: noktalar}"""
    r = _chain(REUTER, ways, (117.6, 5308.8)); r = [p for p in r if p[0] < 55]
    w = _chain(RATHENAU, ways, r[-1])
    a = soften(JUNCTION + r + w[1:])
    south = beside(_chain(PFUNGST, ways, (-500, 6206)), lambda x: -_lerp(ASIDE, x))
    south = [p for p in south if -1470 < p[0] < -506]
    field = [p for p in beside(_chain(EBERST, ways, (-1561, 6450)), lambda x: -_lerp(FIELD, x)) if p[1] > 6515 and p[1] < FIELD_END]
    bed = sorted((p for p in ways[RAILWAY]), key=lambda p: -p[0]); lead = [p for p in even(bed) if TURN - 14 < p[0] < -2215]
    corner = _meet(field[-4], field[-1], even(bed)[190], even(bed)[250])
    b = soften(south + [BEND] + field[:-1], 12)
    a_end = (a[-1][0] - .6, south[0][1] - .4, 28)
    return soften(fillet([*a[:-1], a_end, *b[2:], (*corner, CROSS_R), *lead]), 4, 2)


def _meet(a, b, c, d):
    """İki doğrunun kesiştiği nokta"""
    (px, pz), (qx, qz) = (b[0] - a[0], b[1] - a[1]), (d[0] - c[0], d[1] - c[1]); k = px * qz - pz * qx; t = ((c[0] - a[0]) * qz - (c[1] - a[1]) * qx) / k; return a[0] + px * t, a[1] + pz * t


def halves(mid):
    """(gidiş rayı, dönüş rayının gidiş yönünde yazılmış hâli): gidiş caddenin yanındadır"""
    return [_corner(beside(mid, spread), INNER, INNER_ROAD, -536), _corner(beside(mid, lambda x: -spread(x)), OUTER, None, -512)]


def _corner(track, along, to, x_end):
    """Pfungstädter Straße köşesi: ray önce `along`, sonra `to` doğrusunu izler ve x_end'de eski yerine kavuşur"""
    k = next(i for i, p in enumerate(track) if p[1] > 6105 and p[0] < -440); j = next(i for i, p in enumerate(track) if p[0] < x_end)
    to = to or (track[j], track[j + 6]); corner = _meet(*along, *to)
    return soften(track[:k] + fillet([track[k], *along, (*corner, CORNER_R), to[0] if to[0][0] < corner[0] - 15 else to[1], track[j]]), 4, 2) + track[j + 1:]


def _upto(pts, x): return [p for p in pts if p[0] > x]


def _turn(entry, home):
    """Halka: giriş rayının ucundan sola yarım daire, cadde kenarındaki dönüş doğrusuna teğet"""
    (ax, az), (bx, bz) = entry[-6], entry[-1]; l = math.dist((ax, az), (bx, bz)); u = ((bx - ax) / l, (bz - az) / l); n = (u[1], -u[0]) if u[0] > 0 else (-u[1], u[0]); n = n if n[1] > 0 else (-n[0], -n[1])
    line = LineString(home); far = line.intersection(LineString([(bx, bz), (bx + n[0] * 90, bz + n[1] * 90)])); r = math.dist((bx, bz), (far.x, far.y)) / 2 - .6; c = (bx + n[0] * r, bz + n[1] * r)
    arc = [(c[0] - n[0] * r * math.cos(t) + u[0] * r * math.sin(t), c[1] - n[1] * r * math.cos(t) + u[1] * r * math.sin(t)) for t in (math.pi * i / 60 for i in range(1, 58))]
    s = line.project(Point(arc[-1])) + 6; return arc + list(substring(line, s, line.length).coords), r


def tracks(ways, down, up):
    """{ad: noktalar}: gidiş rayı ile halka sefer yönünde, dönüş rayı gidiş yönünde yazılır. down, up: Linie 1 raylarındaki makas noktaları"""
    out, back = halves(middle(ways)); (dx, dz), (ux, uz) = down, up
    head = fillet([(dx, dz), (dx - .9, out[0][1], 20.4), out[2]]); tail = fillet([(ux, uz), (ux - .9, back[0][1], 20.4), back[2]])
    join = next(p for p in back if p[0] < MEET); out, back = _upto(out, TURN), _upto(back, PART)
    side = [p for p in beside(_chain(CITY, ways, (-2153, 7126)), ROADSIDE) if p[0] < MEADOW][::-1]  # cadde kenarı, dönüş yönünde
    turn, r = _turn(out, side); turn = turn[:-9]; print("halka yarıçapı", round(r, 1))
    home = fillet([turn[-1], (*side[-1], MEADOW_R), (*join, MEADOW_R), back[-14]])
    ring = soften([out[-1], *turn, *home[1:]], 3, 2)
    return dict(out=[*head, *out[3:-1], ring[0]], ring=ring, back=[*tail, *back[3:-13]][::-1])


def southward(back, down, radius=19.5):
    """Pfungstadt'tan gelen raydan güneye, Linie 1'in güneye giden rayına bağlantı: kavşağın içinden döner"""
    near = sorted((p for p in back if 140 < p[0] < 166 and p[1] < 5312), key=lambda p: p[0]); a, b = near[-2], near[-1]
    line = LineString(down); at = lambda z: line.intersection(LineString([(150, z), (220, z)])).centroid; c, d = at(5312), at(5334)
    corner = _meet(a, b, (c.x, c.y), (d.x, d.y)); start = next(p for p in near if math.dist(p, corner) < radius + 4); end = at(corner[1] + radius + 4)
    return fillet([start, (*corner, radius), (end.x, end.y)])


def northward(out, up, radius=22):
    """Eberstadt'tan kuzeye gelen raydan Pfungstadt'a, gidiş rayına bağlantı"""
    near = sorted((p for p in out if 130 < p[0] < 166 and p[1] < 5312), key=lambda p: p[0]); line = LineString(up); at = lambda z: line.intersection(LineString([(150, z), (220, z)])).centroid; c, d = at(5303), at(5325)
    corner = _meet(near[-2], near[-1], (c.x, c.y), (d.x, d.y)); end = max((p for p in near if math.dist(p, corner) > radius + 1), key=lambda p: p[0]); start = at(corner[1] + radius + 4)
    return fillet([(start.x, start.y), (*corner, radius), end])


def tightest(pts, span=4):
    p = even(pts); best = (1e9, None)
    for i in range(span, len(p) - span):
        a, b, c = p[i - span], p[i], p[i + span]; t = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0]); t = abs((t + math.pi) % (2 * math.pi) - math.pi)
        if t > 1e-6: best = min(best, (math.dist(a, c) / 2 / t, b))
    return best
