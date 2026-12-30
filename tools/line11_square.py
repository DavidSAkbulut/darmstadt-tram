"""Linie 11 haritasında Katharinenstraße: dönel kavşağın yerine ışıklı kavşak ve duraktan başlayan meydan. Normal haritada yoktur.
Peronlar kuzeye kayar; tramvay, dönel kavşaktan boşalan yerden Reuterallee'ye döner, güneydeki bahçelere girmez."""
import math
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

NORTH_END, SOUTH_ROAD = 75250068, 359444107    # Heidelberger Landstraße'nin kavşağa kuzeyden ve güneyden gelen parçaları
KATHARINA_WEST, PARK_PATH = 1136752572, 1136752569  # Katharinenstraße'nin batı ucu ve parktan ona çıkan yol
GONE = {337256408, 359444111, 359444114, 1136738649, 363630697, 359444116, 359444115, 28267916, 1136738647, 377754726,          # dönel kavşak ve kolları
        1136752568,                                                                                                          # rayın eski araba geçidi
        1136738641, 1136738642, 1136738644, 1136738646, 1136752565, 1136752566, 1136752586,                                   # yeşil adalar
        1457766949, 1457766950, 1457766951, 1457766952, 1457766953, 1457766955, 1457766956, 1457766959, 1457766960, 1457766961, 1457766962,
        1136738637, 1136738639, 1136738640, 1136738648, 1136738650, 1136738651, 1136738652, 1136738653,                       # eski yaya geçitleri
        1136738654, 1136738656, 1457766958, 1544591354}                                                                                   # batı peronunun çiti: meydana açılır
OLD = box(136, 5230, 201.5, 5326)              # kavşağın eski ışıkları, geçitleri ve durak noktaları
KEPT_NODES = ("tree", "street_lamp")
AXIS = [(174.9, 5262), (173.2, 5302)]          # Heidelberger Landstraße'nin yeni ekseni; uçları eski yollara bağlanır
REUTER = [(172.9, 5305.5), (166, 5305.8), (158, 5305.9), (146, 5306.3), (136, 5307.1), (127, 5308.5), (118, 5310.9), (109.5, 5314.6), (101.7, 5318.4)]
EXIT = [(195, 5229.9), (187.8, 5229.2), (177.7, 5228.2)]  # Katharinenstraße'nin raydan geçip ana caddeye çıktığı yer
S_BEND = [(222.5, 5249.1), (206.5, 5248.6), (208.5, 5231.2), EXIT[0]]  # sokağın S dönüşü: Bézier'nin uçları ve tutamakları
PATH_START = (204.8, 5237.6)                   # parktaki yolun S dönüşüne bağlandığı yer
OLD_CORNER = [(200.2, 5238.5), (201.6, 5243), (206.5, 5247.6), (214, 5250.5), (199.4, 5250.5)]  # sokağın eski ucu: yeşil köşe
MOVED = {10596620838: (201.2, 5246.2), 10596620839: (205.5, 5247.4)}  # S dönüşünün yerindeki iki ağaç
CENTRES = {"down": 5257.0, "up": 5258.0}       # peron ortalarının z'si
LONG, FRONT = 46, 3.5                          # peronun boyu ve trenin burnunun peron ucuna uzaklığı, metre
PLATFORMS = {76499896: "down", 76499891: "up"}
SHELTERS = {1544322337: (.9, -19.5), 1544322339: (.7, -16)}  # durak evlerinin kaydığı yer
EAST_FENCE, LONG_FENCE = 1136738655, 1544591361  # doğu peronunun arkası; kuzeyden gelen çit geçitten önce biter
SOUTH_FENCE, FENCE_FROM = 1544322341, 5341      # güneydeki çit, bağlantı raylarının makaslarından sonra başlar
BIKES = [179.9, 5245, 0.9995, 0.03, 7.6, 2.0]
PAVED = [
    [(178, 5232), (194, 5232), (193.6, 5300), (191.5, 5322), (175, 5322)],
    [(171.6, 5282), (170, 5300), (127, 5304), (112, 5311), (110, 5307), (126, 5299), (141, 5296), (151, 5289), (161, 5281), (167, 5270), (171, 5262)],
    [(170, 5306), (169, 5337), (161.2, 5337), (161.2, 5325), (153, 5318), (141, 5316), (126, 5318.4), (113, 5323.4), (107, 5321), (118, 5311), (136, 5307)]]
TREES = [(146, 5295), (154, 5293.5), (162, 5292), (167, 5285), (162.5, 5320), (165, 5327), (165, 5333.5)]
WALKS = [(174, 5287.5), (172.1, 5321), (138, 5307)]  # yaya geçitleri: iki cadde kolu ve Reuterallee
CORNER = [(94, 5306), (99, 5311.5), (102.5, 5316)]  # Ostpreußenstraße'nin Reuterallee'ye bağlandığı köşe
SIDE = 1.45                                    # araba şeridinin yol ortasına uzaklığı
SEAM = (55.7, 5395.9)                          # Reuterallee'de üretecin şeritlerinin kavşağın şeritlerine eklendiği yer
REST = [(94, 5325.6), (88.6, 5333), (85, 5339.5), (75, 5358)]  # Reuterallee'nin ekseni, kavşaktan SEAM'e


def paved(): return unary_union([Polygon(p).buffer(0) for p in PAVED])


def _at_z(line, z): return line.intersection(LineString([(0, z), (400, z)])).centroid


def halts(flat, down, up):
    """Trenin burnunun durduğu yeni noktalar: (güneye giden, kuzeye giden)"""
    a, b = (_at_z(LineString(flat[i]), z) for i, z in ((down, CENTRES["down"] + LONG / 2 - FRONT), (up, CENTRES["up"] - LONG / 2 + FRONT)))
    return (a.x, a.y), (b.x, b.y)


def bend(k=16):
    """S dönüşünün noktaları, doğudan batıya"""
    a, b, c, d = S_BEND; at = lambda t, i: (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]
    return [(at(j / k, 0), at(j / k, 1)) for j in range(k + 1)]


def adapted(e, flat, geo, platform, tracks):
    """Meydanda değişen öğe; None ise kalkar, değişmeyen olduğu gibi döner"""
    i = e["id"]
    if i in GONE: return None
    if i in MOVED: return e | geo([MOVED[i]])[0]
    if i == KATHARINA_WEST: return e | dict(geometry=geo([flat[i][0], *bend(), *EXIT[1:]]))
    if i == PARK_PATH: return e | dict(geometry=geo([PATH_START, *(p for p in flat[i] if p[0] > 207 or p[1] < 5230)]))
    if i in PLATFORMS: track = tracks[PLATFORMS[i]]; c = _at_z(LineString(track), CENTRES[PLATFORMS[i]]); return e | dict(geometry=geo(platform(track, (c.x, c.y), LONG)))
    if i in SHELTERS: dx, dz = SHELTERS[i]; return e | dict(geometry=geo([(x + dx, z + dz) for x, z in flat[i]]))
    if i == EAST_FENCE: track = tracks["up"]; c = _at_z(LineString(track), CENTRES["up"]); edge = platform(track, (c.x, c.y), LONG)[:-1]; return e | dict(geometry=geo(edge[len(edge) // 2:]))
    if i == SOUTH_FENCE: q = _at_z(LineString(flat[i]), FENCE_FROM); return e | dict(geometry=geo([(q.x, q.y)] + [p for p in flat[i] if p[1] > FENCE_FROM]))
    if i == LONG_FENCE: return e | dict(geometry=geo([p for p in flat[i] if p[1] < 5200] + [(193.4, 5222)]))
    return e


def keeps(e, project):
    """Eski kavşağın düğümlerinden yalnız ağaçlar ve lambalar kalır"""
    if not OLD.contains(Point(project(e))): return True
    tags = e.get("tags", {}); return tags.get("natural") in KEPT_NODES or tags.get("highway") in KEPT_NODES


def additions(flat, geo, down, up):
    """Yeni yollar, meydan, geçitler ve ağaçlar OSM öğesi olarak"""
    way = lambda i, pts, **tags: dict(type="way", id=i, geometry=geo(pts), nodes=[], tags=tags)
    node = lambda i, p, **tags: dict(type="node", id=i, **geo([p])[0], tags=tags)
    north = min((flat[NORTH_END][0], flat[NORTH_END][-1]), key=lambda p: math.dist(p, AXIS[0])); south = min((flat[SOUTH_ROAD][0], flat[SOUTH_ROAD][-1]), key=lambda p: math.dist(p, AXIS[-1]))
    link = LineString(EXIT)
    roads = [way(9911501, [north, *AXIS, south], highway="tertiary", lanes="2", name="Heidelberger Landstraße"), way(9911502, REUTER, highway="tertiary", lanes="2", name="Reuterallee"),
             way(9911504, CORNER, highway="unclassified"), way(9911505, [*OLD_CORNER, OLD_CORNER[0]], landuse="grass")]
    squares = [way(9911510 + k, [*p, p[0]], highway="pedestrian", area="yes") for k, p in enumerate(PAVED)]
    gates = [link.intersection(LineString(flat[i])).centroid for i in (down, up)]
    return roads + squares + [node(9911520 + k, (q.x, q.y), railway="tram_level_crossing") for k, q in enumerate(gates)] \
        + [node(9911530 + k, p, highway="crossing", crossing="traffic_signals") for k, p in enumerate(WALKS)] + [node(9911540 + k, p, natural="tree") for k, p in enumerate(TREES)]


def _beside(pts, off):
    line = LineString(pts); side = line.parallel_offset(off, "right"); c = list(side.coords); return c if math.dist(c[0], pts[0]) < math.dist(c[-1], pts[0]) else c[::-1]


def turning(lanes, smooth):
    """Reuterallee'nin iki şeridini kavşakta Heidelberger Landstraße'nin güney koluna bağlar. y: dünyanın güneyi"""
    def through(sign):  # kavşaktan güneye (1) ya da kuzeye (-1) giden ana şerit
        for l in lanes:
            for p, q in zip(l["p"], l["p"][1:]):
                if p[0] > 165 and abs(p[1] - 5340) < 7 and 160 < p[0] < 182 and (q[1] - p[1]) * sign > 0 and l["l"] > 400: return l
        raise ValueError("ana şerit yok")
    near = lambda p: math.dist(p, SEAM) < 14; into = next(l for l in lanes if near(l["p"][-1])); away = next(l for l in lanes if near(l["p"][0]))
    axis = [p for p in [*REUTER, *REST] if p[0] < 163]; south, north = through(1), through(-1)
    onto = [p for p in south["p"] if p[1] > 5318]; first = next(i for i, p in enumerate(north["p"]) if p[1] < 5318)
    enter = [*into["p"], *_beside(axis[::-1], SIDE), (165.5, 5309), *onto]; leave = [*north["p"][:first], (171.5, 5308.5), (167, 5304.9), *_beside(axis, SIDE), *away["p"]]
    made = []
    for pts, name in ((enter, "in"), (leave, "out")): p = smooth(pts, 1.5); made.append({**south, "p": p, "y": [0.0] * len(p), "l": LineString(p).length, "shares": True, "turns": name})
    return [*(l for l in lanes if l is not into and l is not away), *made]


MIDDLE, NEAR = Point(173, 5305), 34
STOP_X, POST = 152, (153.5, 5313)              # Reuterallee'den gelen arabanın durduğu x ve ışığının direği
STOP_Z, SOUTH_POST = 5326.5, (176.6, 5327)     # güneyden gelenlerin durduğu z: yaya geçidinin gerisi
BACK_OFF = 9.5                                 # kuzeyden gelenin çizgisi de yaya geçidinin gerisindedir, metre


def _light(l, line, x):
    """Meydanın bir ışığı, yaya geçidinin gerisinde: [durma, çıkış, kavşak, faz, raydan geçer mi, direk x, z]"""
    phase = 1 if l.get("turns") else 0; at = lambda test: float(next(k for k in range(int(line.length)) if test(line.interpolate(k)) and line.interpolate(k).distance(MIDDLE) < 60))
    if l.get("turns") == "in": return [at(lambda p: p.x > STOP_X), x[1], x[2], phase, x[4], *POST]
    a, b = line.interpolate(x[0]), line.interpolate(x[0] + 1)
    if b.y < a.y: return [at(lambda p: p.y < STOP_Z), x[1], x[2], phase, x[4], *SOUTH_POST]
    p = line.interpolate(x[0] - BACK_OFF); return [round(x[0] - BACK_OFF, 1), x[1], x[2], phase, x[4], round(x[5] + p.x - a.x, 1), round(x[6] + p.y - a.y, 1)]


def set_phases(lanes):
    """Meydandaki ışıklar: dönen arabalar, ana cadde kırmızıdayken geçer. "turns" haritaya yazılmaz"""
    out = []; node = next(x[2] for l in lanes if not l.get("turns") for x in l["x"] if LineString(l["p"]).interpolate(x[0]).distance(MIDDLE) < NEAR)
    for l in lanes:
        line = LineString(l["p"]); is_near = lambda x: line.interpolate(x[0]).distance(MIDDLE) < NEAR + 6 and x[2] == node
        xs = [_light(l, line, x) if is_near(x) else x for x in l["x"]]
        if l.get("turns") and not any(is_near(x) for x in l["x"]): raise ValueError(f"dönen şeritte ışık yok: {l['turns']}")
        out.append({**{k: v for k, v in l.items() if k != "turns"}, "x": xs})
    return out
